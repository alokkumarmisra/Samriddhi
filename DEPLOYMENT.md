# Samriddhi Travels — Deployment Guide (Cloudflare + Render + Neon Postgres)

Follow this quick guide to deploy Samriddhi Travels across your preferred modern cloud stack.

---

## 1. Database Setup (Neon Postgres)
1. Go to [Neon Console](https://console.neon.tech) and create a new project (e.g., `samriddhi-travels`).
2. Copy your **Pooled Connection String** (format: `postgres://user:pass@host/dbname?sslmode=require`).
3. Run Drizzle / Prisma or let the backend auto-migrate your tables upon first boot.

---

## 2. Backend API Setup (Render)
1. Push your repository to GitHub.
2. In [Render Dashboard](https://dashboard.render.com), create a new **Web Service** connected to your repository.
3. Configure settings:
   - **Build Command**: `npm install && npm run build`
   - **Start Command**: `tsx server.ts`
4. Add the following **Environment Variables** in Render:
   - `DATABASE_URL` = `postgres://...` (your Neon Postgres connection string)
   - `NODE_ENV` = `production`
   - `CORS_ORIGIN` = `https://your-cloudflare-pages-domain.pages.dev`
   - `JWT_SECRET` = `your_secure_random_string`
   - `SMTP_HOST`, `SMTP_PORT`, `SMTP_USER`, `SMTP_PASS` (optional, for live Email OTP)

---

## 3. Frontend Static Hosting (Cloudflare Pages)
1. In [Cloudflare Dashboard](https://dash.cloudflare.com), go to **Workers & Pages** → **Create Application** → **Pages** → Connect your GitHub repository.
2. Configure build settings:
   - **Framework preset**: `Vite`
   - **Build command**: `npm run build`
   - **Build output directory**: `dist`
3. Add the following **Environment Variable** in Cloudflare Pages:
   - `VITE_API_BASE_URL` = `https://your-render-backend-name.onrender.com` (Your Render API URL)
4. **Important Note on Wrangler Deploy / Preview**:
   - If deploying via Cloudflare Wrangler CLI instead of dashboard Git integration, use:
     ```sh
     npx wrangler pages deploy dist
     ```
     Do **not** use `npx wrangler preview` or `npx wrangler deploy` (which expect a Workers script entry point rather than a static Vite build).
