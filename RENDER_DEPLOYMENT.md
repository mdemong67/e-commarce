# 🚀 Render.com Deployment Guide for UniqDrop

Deploying UniqDrop on **Render.com** is much simpler, faster, and more reliable than Vercel because Render runs a persistent standard Node.js Express server + static React frontend.

---

## 📋 Step-by-Step Render Deployment Guide

### Step 1: Push Code to GitHub
Ensure all latest code is committed and pushed to your GitHub repository:
`https://github.com/myself-robiul/uniqdrop.git`

---

### Step 2: Create a Web Service on Render
1. Go to [Render Dashboard](https://dashboard.render.com/) and log in (or sign up free).
2. Click **New +** ➔ Select **Web Service**.
3. Connect your GitHub account and select your repository: **`myself-robiul/uniqdrop`**.

---

### Step 3: Configure Settings on Render
Fill in the following details on the setup page:

* **Name**: `uniqdrop` (or any name you like)
* **Region**: Oregon (US West) or Singapore / Frankfurt
* **Branch**: `main`
* **Root Directory**: *(leave blank)*
* **Environment**: `Node`
* **Build Command**: `npm install && npm run build`
* **Start Command**: `npm start`
* **Instance Type**: `Free`

---

### Step 4: Add Environment Variables on Render
Click on **Advanced** ➔ **Add Environment Variable** and add the following keys from your `.env`:

| Key | Value |
| :--- | :--- |
| `NODE_ENV` | `production` |
| `SUPABASE_URL` | `your_supabase_url_here` |
| `SUPABASE_ANON_KEY` | `your_supabase_anon_key_here` |
| `SUPABASE_SERVICE_ROLE_KEY` | `your_supabase_service_role_key_here` |
| `VITE_SUPABASE_URL` | `your_supabase_url_here` |
| `VITE_SUPABASE_ANON_KEY` | `your_supabase_anon_key_here` |
| `ADMIN_USERNAME` | `your_admin_username_here` |
| `ADMIN_PASSWORD` | `your_admin_password_here` |
| `CLOUDINARY_CLOUD_NAME` | `your_cloudinary_cloud_name_here` |
| `CLOUDINARY_API_KEY` | `your_cloudinary_api_key_here` |
| `CLOUDINARY_API_SECRET` | `your_cloudinary_api_secret_here` |
| `VITE_CLOUDINARY_UPLOAD_PRESET` | `your_cloudinary_upload_preset_here` |

---

### Step 5: Deploy!
Click **Create Web Service**.

Render will automatically:
1. Run `npm run build` (builds React frontend & Node backend).
2. Run `npm start` (starts persistent Express server).
3. Connect to Supabase database.
4. Provide you with a live URL (e.g. `https://uniqdrop.onrender.com`).

All features (Customer Store, Place Order, Coupon Validate, Admin Login, Analytics) will work 100% smoothly without any Vercel serverless issues!
