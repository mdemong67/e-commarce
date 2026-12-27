# 🚀 UniqDrop Deployment Guide (Render + Supabase)

Your application is configured as a full-stack web application hosted on **Render.com** with a **Supabase PostgreSQL** cloud database.

- **Frontend & API**: Hosted on **Render.com** (Node.js persistent Express server + Vite React SPA)
- **Database**: Hosted on **Supabase** (PostgreSQL)

---

## 🗄️ Step 1: Set up Supabase Database

1. Go to [Supabase.com](https://supabase.com) and create a free account & project.
2. In your Supabase Dashboard, go to **SQL Editor** and run the contents of `supabase_schema.sql` (found in the root directory of this repository) to set up all tables and default data.
3. Go to **Project Settings > API** in your Supabase dashboard.
4. Copy the following credentials:
   - **Project URL** (`https://xxx.supabase.co`)
   - **anon / public key**
   - **service_role key** (secret key)

---

## 🌐 Step 2: Deploy to Render.com

1. Push this repository to **GitHub**.
2. Go to [Render Dashboard](https://dashboard.render.com/) and log in.
3. Click **New +** ➔ Select **Web Service**.
4. Connect your GitHub account and select your repository: `uniqdrop`.
5. Configure settings:
   - **Environment**: `Node`
   - **Build Command**: `npm install && npm run build`
   - **Start Command**: `npm start`
6. Go to **Environment Variables** in Render and add:
   - `NODE_ENV` = `production`
   - `SUPABASE_URL` = `https://your-project.supabase.co`
   - `SUPABASE_SERVICE_ROLE_KEY` = `your_service_role_key`
   - `SUPABASE_ANON_KEY` = `your_anon_key`
   - `VITE_SUPABASE_URL` = `https://your-project.supabase.co`
   - `VITE_SUPABASE_ANON_KEY` = `your_anon_key`
   - `ADMIN_USERNAME` = `your_admin_username`
   - `ADMIN_PASSWORD` = `your_strong_admin_password`
7. Click **Create Web Service**.

---

## 🎯 Verification Checklist

- [x] **Frontend & Express API (Render)** loads fast with persistent Node.js Express server.
- [x] **XML Sitemap (Render)** served cleanly at `/sitemap.xml` with `application/xml` Content-Type.
- [x] **Database (Supabase)** handles products, categories, orders, customers, coupons, reviews, and settings seamlessly.
