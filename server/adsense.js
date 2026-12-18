import crypto from "node:crypto";
import { db } from "./db.js";

const adsenseApi = "https://adsense.googleapis.com/v2";
const googleTokenUrl = "https://oauth2.googleapis.com/token";
const adsenseScope = "https://www.googleapis.com/auth/adsense.readonly";
const stateLifetimeMs = 10 * 60 * 1000;

function oauthConfig() {
  const { ADSENSE_OAUTH_CLIENT_ID, ADSENSE_OAUTH_CLIENT_SECRET, ADSENSE_OAUTH_REDIRECT_URI } = process.env;
  return ADSENSE_OAUTH_CLIENT_ID && ADSENSE_OAUTH_CLIENT_SECRET && ADSENSE_OAUTH_REDIRECT_URI
    ? { clientId: ADSENSE_OAUTH_CLIENT_ID, clientSecret: ADSENSE_OAUTH_CLIENT_SECRET, redirectUri: ADSENSE_OAUTH_REDIRECT_URI }
    : null;
}

function encryptionKey(secret) {
  return crypto.createHash("sha256").update(`venukart-adsense:${secret}`).digest();
}

export function adsenseConfigured() {
  return Boolean(oauthConfig());
}

export function getAdsenseConnection() {
  return db.prepare("SELECT * FROM adsense_connection WHERE id = 1").get() || null;
}

function encryptRefreshToken(refreshToken, secret) {
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv("aes-256-gcm", encryptionKey(secret), iv);
  const encrypted = Buffer.concat([cipher.update(refreshToken, "utf8"), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString("base64");
}

function decryptRefreshToken(encryptedToken, secret) {
  const payload = Buffer.from(encryptedToken, "base64");
  if (payload.length < 29) throw new Error("Stored AdSense connection is invalid.");
  const iv = payload.subarray(0, 12);
  const authTag = payload.subarray(12, 28);
  const ciphertext = payload.subarray(28);
  const decipher = crypto.createDecipheriv("aes-256-gcm", encryptionKey(secret), iv);
  decipher.setAuthTag(authTag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString("utf8");
}

export function createAdsenseAuthorizationUrl(secret) {
  const config = oauthConfig();
  if (!config) throw new Error("Configure the AdSense OAuth client ID, secret, and redirect URL on the server first.");

  const state = crypto.randomBytes(32).toString("hex");
  db.prepare("DELETE FROM adsense_oauth_states WHERE created_at < ?").run(Date.now() - stateLifetimeMs);
  db.prepare("INSERT INTO adsense_oauth_states (state, created_at) VALUES (?, ?)").run(state, Date.now());
  const url = new URL("https://accounts.google.com/o/oauth2/v2/auth");
  url.search = new URLSearchParams({
    client_id: config.clientId,
    redirect_uri: config.redirectUri,
    response_type: "code",
    scope: adsenseScope,
    access_type: "offline",
    prompt: "consent",
    include_granted_scopes: "true",
    state,
  }).toString();
  return url.toString();
}

export function consumeAdsenseOAuthState(state) {
  if (typeof state !== "string" || !/^[a-f0-9]{64}$/.test(state)) return false;
  const now = Date.now();
  const result = db.prepare("DELETE FROM adsense_oauth_states WHERE state = ? AND created_at >= ?").run(state, now - stateLifetimeMs);
  return result.changes === 1;
}

export async function exchangeAdsenseAuthorizationCode(code, secret) {
  const config = oauthConfig();
  if (!config) throw new Error("AdSense OAuth is not configured on the server.");

  const response = await fetch(googleTokenUrl, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      code,
      client_id: config.clientId,
      client_secret: config.clientSecret,
      redirect_uri: config.redirectUri,
      grant_type: "authorization_code",
    }),
    signal: AbortSignal.timeout(15000),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || !result.refresh_token) {
    throw new Error("Google did not provide an AdSense refresh token. Please reconnect and grant read-only access.");
  }

  db.prepare(`
    INSERT INTO adsense_connection (id, encrypted_refresh_token, account_name, connected_at)
    VALUES (1, ?, '', datetime('now'))
    ON CONFLICT(id) DO UPDATE SET
      encrypted_refresh_token = excluded.encrypted_refresh_token,
      account_name = '',
      connected_at = excluded.connected_at
  `).run(encryptRefreshToken(result.refresh_token, secret));
}

async function getAccessToken(connection, secret) {
  const config = oauthConfig();
  if (!config) throw new Error("AdSense OAuth is not configured on the server.");

  let refreshToken;
  try {
    refreshToken = decryptRefreshToken(connection.encrypted_refresh_token, secret);
  } catch {
    throw new Error("The saved AdSense connection cannot be decrypted. Reconnect AdSense after checking the server JWT_SECRET.");
  }

  const response = await fetch(googleTokenUrl, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      client_id: config.clientId,
      client_secret: config.clientSecret,
      refresh_token: refreshToken,
      grant_type: "refresh_token",
    }),
    signal: AbortSignal.timeout(15000),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || !result.access_token) {
    throw new Error("AdSense authorization expired or was revoked. Reconnect AdSense and try again.");
  }
  return result.access_token;
}

async function adsenseGet(url, accessToken) {
  const response = await fetch(url, {
    headers: { Authorization: `Bearer ${accessToken}` },
    signal: AbortSignal.timeout(15000),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok) {
    const message = typeof result.error?.message === "string" ? result.error.message : "";
    throw new Error(message || `AdSense API request failed (${response.status}).`);
  }
  return result;
}

export async function getAdsenseWallet(secret) {
  if (!adsenseConfigured()) {
    return { status: "setup_required" };
  }
  const connection = getAdsenseConnection();
  if (!connection) {
    return { status: "not_connected" };
  }

  try {
    const accessToken = await getAccessToken(connection, secret);
    const result = await adsenseGet(`${adsenseApi}/accounts?pageSize=100`, accessToken);
    const accounts = (result.accounts || []).map((account) => ({
      name: account.name,
      displayName: account.displayName,
      state: account.state,
    }));

    if (!connection.account_name) return { status: "choose_account", accounts };
    const account = accounts.find((item) => item.name === connection.account_name);
    if (!account) {
      return { status: "choose_account", accounts, warning: "The selected account is no longer available. Choose an account again." };
    }

    const paymentResult = await adsenseGet(`${adsenseApi}/${account.name}/payments`, accessToken);
    const payments = (paymentResult.payments || []).filter((payment) => /\/payments\/(unpaid|\d{4}-\d{2}-\d{2})$/.test(payment.name));
    const unpaidPayment = payments.find((payment) => payment.name.endsWith("/payments/unpaid")) || null;
    const paidPayments = payments
      .filter((payment) => /\/payments\/\d{4}-\d{2}-\d{2}$/.test(payment.name))
      .sort((a, b) => b.name.localeCompare(a.name))
      .slice(0, 6)
      .map((payment) => ({ amount: payment.amount, date: payment.date || null }));

    return {
      status: "connected",
      account,
      unpaidPayment: unpaidPayment ? { amount: unpaidPayment.amount } : null,
      paidPayments,
      refreshedAt: new Date().toISOString(),
    };
  } catch (error) {
    console.error("Could not retrieve AdSense wallet data:", error.message);
    throw new Error(error.message.startsWith("AdSense authorization") || error.message.startsWith("The saved AdSense")
      ? error.message
      : "Could not retrieve AdSense payments. Check that the AdSense Management API is enabled and access is granted.");
  }
}

export async function selectAdsenseAccount(accountName, secret) {
  if (typeof accountName !== "string" || !/^accounts\/pub-\d+$/.test(accountName)) {
    throw new Error("Choose a valid AdSense publisher account.");
  }
  const connection = getAdsenseConnection();
  if (!connection) throw new Error("Connect an AdSense account before selecting it.");
  const accessToken = await getAccessToken(connection, secret);
  const result = await adsenseGet(`${adsenseApi}/accounts?pageSize=100`, accessToken);
  if (!(result.accounts || []).some((account) => account.name === accountName)) {
    throw new Error("That AdSense account is not available to the connected Google account.");
  }
  db.prepare("UPDATE adsense_connection SET account_name = ? WHERE id = 1").run(accountName);
}
