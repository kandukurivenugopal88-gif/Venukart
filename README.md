# Venukart

Venukart is a small affiliate-discovery storefront with a React storefront, an Express API, and a persistent SQLite database.

## Run it locally

1. Install Node.js 20 or newer.
2. From this folder, install dependencies:

   ```sh
   npm install
   ```

3. Copy `.env.example` to `.env`. Set a private admin email and password (at least 12 characters). The example password is for local development only; change it before sharing or deploying the site. Set `JWT_SECRET` to a random secret of at least 32 characters for production.
4. Start the frontend and API together:

   ```sh
   npm run dev
   ```

5. Open the Vite URL printed in the terminal (normally `http://localhost:5173`). The admin sign-in is at `/admin`.

The API creates an empty `data/venukart.sqlite` automatically. Add your own finds from the admin dashboard. The database and environment file are local and ignored by Git.

## What is included

- Responsive storefront, product search, category filters, product photo/video details and direct shopping links.
- Customer likes, unique product views (per visitor, per product, per day), and affiliate-link click counts stored in SQLite.
- Password-protected admin dashboard for product management, performance totals, and new-like notifications. The dashboard refreshes its notifications every 30 seconds.
- An admin AdSense wallet that reads the provider's unpaid balance and recent payments. Payouts remain under Google's control; Venukart does not initiate transfers.
- Product-help chatbot that finds items from the store catalogue and shares their details and shopping links. It does not use an external AI service.
- Facebook, Instagram and YouTube links in the footer.
- An ad slot that displays a partner enquiry placeholder until a Google AdSense client and slot are configured.

## Admin and products

Set `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `.env`, then open `/admin`. To add a find, enter its name, choose Photo or Video, upload the matching media, set the price, choose a rating from 1.1 to 5.0 stars, and add its shopping link. Video finds can also include an optional product/saree photo; it appears on the product card, and shoppers can switch between the photo and video in the details view. The selected rating appears beside the product price. Photo products appear in the separate **Photo finds** section; video products appear in **Video finds**. Photo uploads support JPG, PNG, WebP and GIF up to 15 MB. Video uploads support MP4, WebM and MOV up to 100 MB. Prices are entered as numbers and displayed with the ₹ symbol.

Enter your own approved affiliate URLs in the admin dashboard before promoting the site. Affiliate program approval and account-specific tracking IDs are separate from this project.

## Advertising

Venukart does not automatically earn ad revenue just by displaying an ad slot. Apply for and receive approval from Google AdSense, add the publisher client ID and ad slot to `.env` as `VITE_ADSENSE_CLIENT` and `VITE_ADSENSE_SLOT`, then build and deploy the site. Ad serving and payment remain subject to Google's approval, policies, and site verification. Do not click your own ads.

### Connect the admin wallet to AdSense

The admin wallet uses Google's AdSense Management API to retrieve the actual unpaid balance and payment history. It never estimates earnings or starts transfers. Google handles payment thresholds, payout timing, and bank details in the AdSense account.

1. Apply for AdSense and enable the AdSense Management API in a Google Cloud project.
2. Configure a Google OAuth web application and add the exact callback URL below to its authorized redirect URIs:

   ```text
   http://localhost:4000/api/admin/adsense/callback
   ```

3. Add these server-only settings to `.env` and restart the API:

   ```text
   ADSENSE_OAUTH_CLIENT_ID=your-oauth-client-id
   ADSENSE_OAUTH_CLIENT_SECRET=your-oauth-client-secret
   ADSENSE_OAUTH_REDIRECT_URI=http://localhost:4000/api/admin/adsense/callback
   ADSENSE_APP_URL=http://localhost:5173/admin#wallet
   ```

4. Sign in as admin, open **Wallet**, choose **Connect AdSense**, grant read-only access, and select the payments account.

Keep the OAuth client secret and `.env` private. For production, use your deployed HTTPS callback URL in both Google Cloud and `ADSENSE_OAUTH_REDIRECT_URI`; set `ADSENSE_APP_URL` to your public admin wallet URL. Never add OAuth secrets to `VITE_` variables, since those are exposed to the browser.

## Build and deploy

```sh
npm run build
npm start
```

In production, set `NODE_ENV=production`, `PORT`, `JWT_SECRET`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, and (if needed) `DB_PATH` in the hosting environment. The Express server serves the built frontend and API from the same origin. Use persistent storage for the SQLite database; ephemeral hosting filesystems will lose product and analytics data when restarted.

Uploaded product media is stored in `public/uploads`. Use persistent storage for this directory in production as well as for the database, or uploaded files will be lost when an ephemeral host restarts.

The storefront includes a brief affiliate disclosure. Add any additional privacy, cookie, affiliate, and advertising disclosures required by your hosting location, affiliate programs, and ad provider before launch.
