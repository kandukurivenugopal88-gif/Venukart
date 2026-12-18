import "dotenv/config";
import express from "express";
import fs from "node:fs";
import multer from "multer";
import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import crypto from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { db, seedAdmin } from "./db.js";
import {
  consumeAdsenseOAuthState,
  createAdsenseAuthorizationUrl,
  exchangeAdsenseAuthorizationCode,
  getAdsenseWallet,
  selectAdsenseAccount,
} from "./adsense.js";

const app = express();
const port = Number(process.env.PORT || 4000);
const jwtSecret = process.env.JWT_SECRET;
const admin = seedAdmin();

if (process.env.NODE_ENV === "production" && (!jwtSecret || jwtSecret.length < 32)) {
  throw new Error("Set JWT_SECRET to a random value of at least 32 characters in production.");
}
const signingSecret = jwtSecret || "local-development-secret-do-not-deploy-venukart";
const serverDirectory = path.dirname(fileURLToPath(import.meta.url));
const uploadDirectory = path.resolve(serverDirectory, "../public/uploads");
fs.mkdirSync(uploadDirectory, { recursive: true });
app.use(express.json({ limit: "50kb" }));
app.use("/uploads", express.static(uploadDirectory, { fallthrough: false }));

const mediaExtensions = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
  "image/gif": ".gif",
  "video/mp4": ".mp4",
  "video/webm": ".webm",
  "video/quicktime": ".mov",
};
const mediaUpload = multer({
  storage: multer.diskStorage({
    destination: (_req, _file, callback) => callback(null, uploadDirectory),
    filename: (_req, file, callback) => callback(null, `${crypto.randomUUID()}${mediaExtensions[file.mimetype]}`),
  }),
  limits: { fileSize: 100 * 1024 * 1024 },
  fileFilter: (_req, file, callback) => {
    if (!mediaExtensions[file.mimetype]) {
      return callback(new Error("Use a JPG, PNG, WebP or GIF photo, or an MP4, WebM or MOV video."));
    }
    return callback(null, true);
  },
});
const receiveProductMedia = mediaUpload.fields([
  { name: "mediaFile", maxCount: 1 },
  { name: "productPhotoFile", maxCount: 1 },
]);

const productSelect = `
  SELECT p.*,
    (SELECT COUNT(*) FROM product_views v WHERE v.product_id = p.id) AS views,
    (SELECT COUNT(*) FROM product_likes l WHERE l.product_id = p.id) AS likes,
    (SELECT COUNT(*) FROM affiliate_clicks c WHERE c.product_id = p.id) AS clicks
  FROM products p
`;

function sendError(res, status, message) {
  return res.status(status).json({ error: message });
}

function validVisitorId(value) {
  return typeof value === "string" && /^[a-zA-Z0-9_-]{8,80}$/.test(value);
}

function validateProduct(body) {
  const required = ["title", "shopping_url"];
  for (const field of required) {
    if (typeof body[field] !== "string" || !body[field].trim()) {
      return `${field.replace("_", " ")} is required.`;
    }
  }
  if (!["image", "video"].includes(body.media_type)) {
    return "Choose whether this find is a photo or a video.";
  }
  const amount = String(body.price || "").trim().replace(/^₹\s*/, "").replace(/,/g, "");
  if (!amount || !/^\d+(?:\.\d{1,2})?$/.test(amount)) {
    return "Enter the product price as a number.";
  }
  const rating = Number(body.rating);
  if (!/^(?:[1-4]\.\d|5(?:\.0)?)$/.test(String(body.rating)) || rating < 1.1 || rating > 5) {
    return "Choose a rating from 1.1 to 5.0 stars.";
  }
  if (body.media_type === "image" && !body.image_url) {
    return "Upload a product photo.";
  }
  if (body.media_type === "video" && !body.media_url) {
    return "Upload a product video.";
  }
  for (const field of ["image_url", "media_url", "shopping_url"]) {
    if (body[field]) {
      if (field !== "shopping_url" && /^\/uploads\/[a-f0-9-]+\.(jpg|png|webp|gif|mp4|webm|mov)$/.test(body[field])) {
        continue;
      }
      try {
        const url = new URL(body[field]);
        if (!["http:", "https:"].includes(url.protocol)) return `${field.replace("_", " ")} must use http or https.`;
      } catch {
        return `${field.replace("_", " ")} must be a valid URL.`;
      }
    }
  }
  return null;
}

function removeUploadedFile(filePath) {
  if (typeof filePath !== "string") return;
  const match = /^\/uploads\/([a-f0-9-]+\.(jpg|png|webp|gif|mp4|webm|mov))$/.exec(filePath);
  if (!match) return;
  const absolutePath = path.join(uploadDirectory, match[1]);
  if (fs.existsSync(absolutePath)) fs.unlinkSync(absolutePath);
}

function uploadedFiles(req) {
  return Object.values(req.files || {}).flat();
}

function cleanupUploadedFiles(req) {
  for (const file of uploadedFiles(req)) {
    removeUploadedFile(`/uploads/${file.filename}`);
  }
}

function receiveMedia(req, res, next) {
  receiveProductMedia(req, res, (error) => {
    if (!error) return next();
    cleanupUploadedFiles(req);
    if (error instanceof multer.MulterError) {
      return sendError(res, error.code === "LIMIT_FILE_SIZE" ? 413 : 400,
        error.code === "LIMIT_FILE_SIZE" ? "The upload is too large. Photos can be up to 15 MB; videos can be up to 100 MB." : error.message);
    }
    if (error instanceof Error && error.message.startsWith("Use a JPG")) {
      return sendError(res, 400, error.message);
    }
    return next(error);
  });
}

function applyUploadedMedia(req) {
  const mediaFile = req.files?.mediaFile?.[0];
  const productPhotoFile = req.files?.productPhotoFile?.[0];
  const reject = (message) => {
    cleanupUploadedFiles(req);
    return message;
  };

  if (req.body.media_type === "image") {
    if (productPhotoFile) return reject("Choose Video as the find type to add a separate product photo.");
    if (mediaFile && !mediaFile.mimetype.startsWith("image/")) {
      return reject("Choose Photo as the find type to upload an image.");
    }
    if (mediaFile?.size > 15 * 1024 * 1024) return reject("Photos can be up to 15 MB.");
    if (mediaFile) req.body.image_url = `/uploads/${mediaFile.filename}`;
    req.body.media_url = "";
    return null;
  }

  if (mediaFile && mediaFile.mimetype.startsWith("image/")) {
    return reject("Choose Photo as the find type to upload an image.");
  }
  if (productPhotoFile && !productPhotoFile.mimetype.startsWith("image/")) {
    return reject("The additional product photo must be an image.");
  }
  if (productPhotoFile?.size > 15 * 1024 * 1024) return reject("Photos can be up to 15 MB.");
  if (mediaFile) req.body.media_url = `/uploads/${mediaFile.filename}`;
  if (productPhotoFile) req.body.image_url = `/uploads/${productPhotoFile.filename}`;
  return null;
}

function requireAdmin(req, res, next) {
  const token = req.headers.authorization?.replace(/^Bearer\s+/i, "");
  if (!token) return sendError(res, 401, "Please sign in to access the admin dashboard.");
  try {
    req.admin = jwt.verify(token, signingSecret);
    return next();
  } catch {
    return sendError(res, 401, "Your admin session has expired. Please sign in again.");
  }
}

app.get("/api/health", (_req, res) => res.json({ ok: true }));

app.get("/api/products", (req, res) => {
  const search = String(req.query.q || "").trim();
  const category = String(req.query.category || "").trim();
  const filters = ["p.active = 1"];
  const params = [];
  if (search) {
    filters.push("(p.title LIKE ? OR p.description LIKE ? OR p.category LIKE ?)");
    params.push(`%${search}%`, `%${search}%`, `%${search}%`);
  }
  if (category && category !== "All") {
    filters.push("p.category = ?");
    params.push(category);
  }
  const products = db.prepare(`${productSelect} WHERE ${filters.join(" AND ")} ORDER BY p.created_at DESC`).all(...params);
  res.json(products);
});

app.get("/api/categories", (_req, res) => {
  res.json(db.prepare("SELECT DISTINCT category FROM products WHERE active = 1 ORDER BY category").all().map((row) => row.category));
});

app.post("/api/products/:id/view", (req, res) => {
  const { visitorId } = req.body || {};
  if (!validVisitorId(visitorId)) return sendError(res, 400, "A valid visitor ID is required.");
  const result = db.prepare("INSERT OR IGNORE INTO product_views (product_id, visitor_id) SELECT id, ? FROM products WHERE id = ? AND active = 1").run(visitorId, req.params.id);
  if (result.changes === 0 && !db.prepare("SELECT id FROM products WHERE id = ? AND active = 1").get(req.params.id)) {
    return sendError(res, 404, "Product not found.");
  }
  res.json({ recorded: result.changes > 0 });
});

app.post("/api/products/:id/like", (req, res) => {
  const { visitorId, liked } = req.body || {};
  if (!validVisitorId(visitorId) || typeof liked !== "boolean") {
    return sendError(res, 400, "A valid visitor ID and like state are required.");
  }
  const product = db.prepare("SELECT id, title FROM products WHERE id = ? AND active = 1").get(req.params.id);
  if (!product) return sendError(res, 404, "Product not found.");
  const changeLike = db.transaction(() => {
    if (liked) {
      const result = db.prepare("INSERT OR IGNORE INTO product_likes (product_id, visitor_id) VALUES (?, ?)").run(product.id, visitorId);
      if (result.changes) {
        db.prepare("INSERT INTO notifications (product_id, message) VALUES (?, ?)").run(product.id, `${product.title} got a new like.`);
      }
    } else {
      db.prepare("DELETE FROM product_likes WHERE product_id = ? AND visitor_id = ?").run(product.id, visitorId);
    }
    return db.prepare("SELECT COUNT(*) AS count FROM product_likes WHERE product_id = ?").get(product.id).count;
  });
  res.json({ liked, likes: changeLike() });
});

app.post("/api/products/:id/click", (req, res) => {
  const product = db.prepare("SELECT id FROM products WHERE id = ? AND active = 1").get(req.params.id);
  if (!product) return sendError(res, 404, "Product not found.");
  db.prepare("INSERT INTO affiliate_clicks (product_id) VALUES (?)").run(product.id);
  res.status(204).end();
});

app.post("/api/chat", (req, res) => {
  const message = typeof req.body?.message === "string" ? req.body.message.trim().slice(0, 300) : "";
  if (!message) return sendError(res, 400, "Enter a question to chat with Venukart.");
  const products = db.prepare(`${productSelect} WHERE p.active = 1 ORDER BY p.created_at DESC`).all();
  const words = message.toLowerCase().split(/[^a-z0-9]+/).filter((word) => word.length > 2);
  const matches = products.map((product) => {
    const text = `${product.title} ${product.category} ${product.description} ${product.badge}`.toLowerCase();
    return { product, score: words.reduce((score, word) => score + (text.includes(word) ? 1 : 0), 0) };
  }).filter((item) => item.score > 0).sort((a, b) => b.score - a.score).slice(0, 3).map((item) => item.product);
  const asksAboutVideo = /video|watch|clip/i.test(message);
  const asksAboutPhoto = /photo|picture|image/i.test(message);
  let reply = matches.length
    ? "I found a few lovely picks that might be what you’re looking for:"
    : "I can help you explore our picks, product photos, videos and shopping links. Try asking about home, style, a product name, or a budget.";
  if (matches.length && asksAboutVideo) reply = "Here are the picks I found. Open a product to see its available photos or videos:";
  if (matches.length && asksAboutPhoto) reply = "Here are the matching picks. Tap any card to see its product photo and details:";
  res.json({ reply, products: matches });
});

app.post("/api/admin/login", (req, res) => {
  const email = typeof req.body?.email === "string" ? req.body.email.toLowerCase().trim() : "";
  const password = typeof req.body?.password === "string" ? req.body.password : "";
  if (email !== admin.email || !bcrypt.compareSync(password, admin.passwordHash)) {
    return sendError(res, 401, "That email and password didn’t match.");
  }
  const token = jwt.sign({ email: admin.email }, signingSecret, { expiresIn: "12h" });
  res.json({ token, email: admin.email });
});

app.get("/api/admin/adsense/connect", requireAdmin, (_req, res) => {
  try {
    res.json({ url: createAdsenseAuthorizationUrl(signingSecret) });
  } catch (error) {
    sendError(res, 503, error.message);
  }
});

app.get("/api/admin/adsense/callback", async (req, res) => {
  const appUrl = process.env.ADSENSE_APP_URL
    || (process.env.NODE_ENV === "production" ? "/admin#wallet" : "http://localhost:5173/admin#wallet");
  const stateAccepted = consumeAdsenseOAuthState(req.query.state);
  if (!stateAccepted) return res.redirect(303, appUrl.replace("#wallet", "?wallet=connect_failed#wallet"));
  if (req.query.error || typeof req.query.code !== "string") {
    return res.redirect(303, appUrl.replace("#wallet", "?wallet=connect_failed#wallet"));
  }
  try {
    await exchangeAdsenseAuthorizationCode(req.query.code, signingSecret);
    return res.redirect(303, appUrl.replace("#wallet", "?wallet=connected#wallet"));
  } catch (error) {
    console.error("AdSense OAuth callback failed:", error.message);
    return res.redirect(303, appUrl.replace("#wallet", "?wallet=connect_failed#wallet"));
  }
});

app.get("/api/admin/wallet", requireAdmin, async (_req, res) => {
  try {
    return res.json(await getAdsenseWallet(signingSecret));
  } catch (error) {
    return sendError(res, 502, error.message);
  }
});

app.put("/api/admin/wallet/account", requireAdmin, async (req, res) => {
  try {
    await selectAdsenseAccount(req.body?.accountName, signingSecret);
    return res.json({ ok: true });
  } catch (error) {
    return sendError(res, 400, error.message);
  }
});

app.get("/api/admin/summary", requireAdmin, (_req, res) => {
  const totals = db.prepare(`
    SELECT
      (SELECT COUNT(*) FROM products WHERE active = 1) AS products,
      (SELECT COUNT(*) FROM product_views) AS views,
      (SELECT COUNT(*) FROM product_likes) AS likes,
      (SELECT COUNT(*) FROM affiliate_clicks) AS clicks,
      (SELECT COUNT(*) FROM notifications WHERE is_read = 0) AS unread
  `).get();
  res.json({
    totals,
    products: db.prepare(`${productSelect} ORDER BY p.created_at DESC`).all(),
    notifications: db.prepare(`
      SELECT n.*, p.title AS product_title
      FROM notifications n JOIN products p ON p.id = n.product_id
      ORDER BY n.created_at DESC LIMIT 20
    `).all(),
  });
});

app.patch("/api/admin/notifications/:id/read", requireAdmin, (req, res) => {
  const result = db.prepare("UPDATE notifications SET is_read = 1 WHERE id = ?").run(req.params.id);
  if (!result.changes) return sendError(res, 404, "Notification not found.");
  res.json({ ok: true });
});

app.post("/api/admin/products", requireAdmin, receiveMedia, (req, res) => {
  const mediaError = applyUploadedMedia(req);
  if (mediaError) return sendError(res, 400, mediaError);
  const error = validateProduct(req.body || {});
  if (error) {
    cleanupUploadedFiles(req);
    return sendError(res, 400, error);
  }
  const product = {
    id: crypto.randomUUID(),
    title: req.body.title.trim(),
    category: String(req.body.category || "Everyday").trim(),
    price: `₹${String(req.body.price).trim().replace(/^₹\s*/, "").replace(/,/g, "")}`,
    rating: Number(req.body.rating),
    description: String(req.body.description || "").trim(),
    image_url: String(req.body.image_url || "").trim(),
    media_type: req.body.media_type || "image",
    media_url: String(req.body.media_url || "").trim(),
    shopping_url: req.body.shopping_url.trim(),
    badge: String(req.body.badge || "").trim(),
  };
  db.prepare(`
    INSERT INTO products (id, title, category, price, description, image_url, media_type, media_url, shopping_url, badge, rating)
    VALUES (@id, @title, @category, @price, @description, @image_url, @media_type, @media_url, @shopping_url, @badge, @rating)
  `).run(product);
  res.status(201).json({ ...product, views: 0, likes: 0, clicks: 0, active: 1 });
});

app.put("/api/admin/products/:id", requireAdmin, receiveMedia, (req, res) => {
  const existing = db.prepare("SELECT * FROM products WHERE id = ?").get(req.params.id);
  if (!existing) {
    cleanupUploadedFiles(req);
    return sendError(res, 404, "Product not found.");
  }
  const mediaError = applyUploadedMedia(req);
  if (mediaError) return sendError(res, 400, mediaError);
  const error = validateProduct(req.body || {});
  if (error) {
    cleanupUploadedFiles(req);
    return sendError(res, 400, error);
  }
  db.prepare(`
    UPDATE products SET title = @title, category = @category, price = @price,
      description = @description, image_url = @image_url, media_type = @media_type,
      media_url = @media_url, shopping_url = @shopping_url, badge = @badge,
      rating = @rating, active = @active
    WHERE id = @id
  `).run({
    ...req.body,
    id: req.params.id,
    title: req.body.title.trim(),
    category: String(req.body.category || "Everyday").trim(),
    price: `₹${String(req.body.price).trim().replace(/^₹\s*/, "").replace(/,/g, "")}`,
    rating: Number(req.body.rating),
    description: String(req.body.description || "").trim(),
    image_url: String(req.body.image_url || "").trim(),
    media_type: req.body.media_type || "image",
    media_url: String(req.body.media_url || "").trim(),
    shopping_url: req.body.shopping_url.trim(),
    badge: String(req.body.badge || "").trim(),
    active: req.body.active === false || req.body.active === "false" ? 0 : 1,
  });
  if (existing.image_url !== req.body.image_url) removeUploadedFile(existing.image_url);
  if (existing.media_url !== req.body.media_url) removeUploadedFile(existing.media_url);
  res.json({ ok: true });
});

app.delete("/api/admin/products/:id", requireAdmin, (req, res) => {
  const product = db.prepare("SELECT image_url, media_url FROM products WHERE id = ?").get(req.params.id);
  if (!product) return sendError(res, 404, "Product not found.");
  const result = db.prepare("DELETE FROM products WHERE id = ?").run(req.params.id);
  if (!result.changes) return sendError(res, 404, "Product not found.");
  removeUploadedFile(product.image_url);
  removeUploadedFile(product.media_url);
  res.status(204).end();
});

const distPath = path.resolve(serverDirectory, "../dist");
if (process.env.NODE_ENV === "production") {
  app.use(express.static(distPath));
  app.get(/.*/, (_req, res) => res.sendFile(path.join(distPath, "index.html")));
}

app.listen(port, () => {
  console.log(`Venukart API ready on http://localhost:${port}`);
});
