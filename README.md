# WAQT — Watch Store

A full-stack watch e-commerce starter built with HTML, CSS, vanilla JavaScript, Node.js, Express and MySQL. The project includes a customer storefront, JWT authentication, shopping cart, Cash on Delivery checkout, order history API, and a protected admin inventory/order dashboard.

## What's included

- `public/` — customer storefront and admin dashboard (HTML/CSS/JS)
- `backend/` — Express API, MySQL connection, authentication and routes
- `api/index.js` — Vercel serverless entry point
- `sql/schema.sql` — database and demo watch catalog
- `vercel.json` — Vercel API routing
- `netlify.toml` — Netlify static hosting and API proxy (replace the placeholder domain)
- `.env.example` — environment variable template

## 1. Requirements

- Node.js 20 or newer
- MySQL Server (Workbench is a database GUI; the MySQL Server service must also be running)
- VS Code or another editor

## 2. Set up MySQL locally

1. Open MySQL Workbench and connect to your local MySQL Server.
2. Open `sql/schema.sql` and execute the complete script. It creates `waqt_store`, its tables and six demo watches.
3. Copy `.env.example` to a new file named `.env` in the project root.
4. Enter your local MySQL host, port, username and password in `.env`. Keep `.env` private; never upload it to GitHub.
5. Set a long random `JWT_SECRET` and change `ADMIN_PASSWORD` to a strong private password.

## 3. Install and run

From the project folder in PowerShell:

```powershell
npm install
npm run check
npm run create-admin
npm start
```

Open `http://localhost:3000` for the store and `http://localhost:3000/admin.html` for the admin dashboard. The admin email/password are the values you set in `.env`.

If `npm` is blocked by Windows PowerShell policy, try `npm.cmd install`, `npm.cmd run check`, `npm.cmd run create-admin`, and `npm.cmd start`.

## 4. Admin inventory workflow

- Sign in at `/admin.html` using the admin account created above.
- Open Inventory → Add new watch.
- Enter the watch name, description, category, price in PKR, quantity and a public image URL.
- Edit a watch to change its price, image or stock.
- Use the Out of stock button to set stock to zero. Use Mark in stock to restore one unit, then edit the quantity to the correct count.
- Products with zero stock cannot be added to the customer cart, and the order API checks stock again inside a database transaction before accepting an order.
- Deleting a product archives it (hides it from the storefront) rather than deleting historical order data.

**Image note:** This version accepts public image URLs in the admin form. It does not upload image files to a storage service. For production, connect Cloudinary or another image host and store its returned URL in `products.image_url`.

## 5. GitHub

1. Create a private or public GitHub repository.
2. Upload the project files, but do not upload `.env` or `node_modules`.
3. Keep `.env.example` in the repository as a template.

## 6. Deploy backend to Vercel

1. Create a cloud MySQL database first (a database on your laptop at `localhost` is not reachable by Vercel).
2. Import `sql/schema.sql` into the cloud database. Use the provider's host, port, database, username and password.
3. Import the same GitHub repository into Vercel.
4. Add these Environment Variables in Vercel Project Settings → Environment Variables: `DB_HOST`, `DB_PORT`, `DB_USER`, `DB_PASSWORD`, `DB_NAME`, `DB_SSL`, `JWT_SECRET`, `ADMIN_NAME`, `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `NODE_ENV=production`, and `CLIENT_ORIGIN` (your Netlify site origin, e.g. `https://your-site.netlify.app`).
5. Deploy. Test `https://YOUR-VERCEL-DOMAIN.vercel.app/api/health`.
6. Create the admin user once against the cloud database. Easiest safe method: temporarily run the project locally with the cloud database credentials in `.env`, run `npm run create-admin`, then remove those cloud credentials from your local `.env` and do not commit them. Alternatively, use a secure one-time admin seed script.

Vercel serverless functions can go idle between requests. This is normal. The API uses a small MySQL connection pool; choose a database plan that supports serverless connections or use the provider's connection pool/proxy if required.

## 7. Deploy frontend to Netlify

1. In `netlify.toml`, replace `https://YOUR-VERCEL-API-DOMAIN.vercel.app` with your real Vercel deployment domain.
2. Import the same GitHub repository into Netlify.
3. Set the publish directory to `public` (already in `netlify.toml`).
4. Deploy. The `/api/*` Netlify redirect proxies API requests to Vercel, so the frontend code can keep using `/api`.
5. Add your exact Netlify site origin to Vercel's `CLIENT_ORIGIN`, then redeploy Vercel if you changed it.

## API overview

- `GET /api/health` — API and database health
- `POST /api/auth/register` — customer registration
- `POST /api/auth/login` — customer/admin login
- `GET /api/auth/me` — current signed-in account
- `GET /api/products` — public catalog (supports `search`, `category`, `sort`)
- `POST /api/orders` — place Cash on Delivery order (customer token required)
- `GET /api/orders/my` — current customer's orders
- `GET /api/admin/summary` — admin dashboard metrics
- `GET/POST /api/admin/products` — list/add products (admin)
- `PUT/PATCH/DELETE /api/admin/products/:id` — edit, stock update or archive (admin)
- `GET /api/admin/orders` — all orders (admin)
- `PATCH /api/admin/orders/:id/status` — update order status (admin)

## Important before taking real orders

- Demo watch prices and stock are sample values in PKR, not verified supplier quotations.
- Demo product images are remote sample images; replace them with product images you own or have permission to use.
- Checkout currently supports Cash on Delivery only. No card/payment gateway is connected.
- Add production-grade rate limiting, email verification, password reset, CSRF strategy if adding cookies, audit logs, backups, privacy/returns policies and proper image uploads before launch.
- Test customer registration, admin login, inventory updates, order creation, stock reduction, and out-of-stock handling on a staging database before going live.
