# Project 24 — Supabase Database Setup Guide

This guide walks you through setting up **PostgreSQL via Supabase** in plain, beginner-friendly steps.

> **Important:** Never paste your **database password**, **secret key**, or **service role key** into chat or public code.

---

## 1. Create or Open Your Supabase Account
1. Go to [https://supabase.com/dashboard](https://supabase.com/dashboard).
2. Click **Sign In** (or **Start your project** to create a free account with GitHub or email).

## 2. Create a New Project
1. Click **New project**.
2. Choose your **Organization** (the default one is fine).
3. Fill in:
   - **Name:** `project-24` (or any name you like)
   - **Database Password:** click **Generate a password**, and save it in a safe password manager (you do **not** put this in the app code).
   - **Region:** pick the closest region to you / your users (e.g., **Mumbai (ap-south-1)** for India).
4. Click **Create new project** and wait 1–2 minutes until the dashboard finishes provisioning.

## 3. Find Your Project URL & Publishable Key
1. In the left sidebar, click **Project Settings** (gear icon) → **API Keys** (or **API** on older layouts).
2. Copy these two **public** values:
   - **Project URL** — looks like `https://abcdefghijkl.supabase.co`
   - **Publishable key** (sometimes labeled **anon public**) — starts with `sb_publishable_...` or `eyJ...`
3. **Do NOT copy** the **Secret key** / **service_role** key into any frontend file.

## 4. Where to Put the Values (Phase 3)
Because Project 24 is a plain static HTML/JS app (no Vite or Next.js build step):
- Open `supabase-config.js` and paste only your **Project URL** and **Publishable key** (placeholders shown below):
  ```js
  url: 'https://YOUR_PROJECT_REF.supabase.co',
  anonKey: 'YOUR_SUPABASE_PUBLISHABLE_OR_ANON_KEY',
  ```
- See [ENVIRONMENT_SETUP.md](ENVIRONMENT_SETUP.md) for the full explanation.

## 5. How Migrations & SQL Files Work
Our database schema lives locally in:
```text
supabase/migrations/001_initial_schema.sql
```
It creates all tables (`profiles`, `user_settings`, `missions`, `mission_completions`, `user_progress`, `weekly_challenges`, `xp_transactions`, `achievements`, `user_achievements`, `app_config`), strict Row Level Security (RLS) policies, and trusted XP functions.

> **Do NOT run it yet** until you review it and approve Phase 3.

### How to Execute the SQL File (When You Approve Phase 3)
1. Open your Supabase project dashboard.
2. In the left sidebar, click **SQL Editor**.
3. Click **New query**.
4. Open [supabase/migrations/001_initial_schema.sql](supabase/migrations/001_initial_schema.sql) in your editor, copy the entire file, and paste it into the Supabase SQL Editor.
5. Click **Run** (or press `Ctrl + Enter`).
6. Confirm you see **Success. No rows returned.**

## 6. How to Verify Table Creation
1. In the left sidebar, click **Table Editor**.
2. Confirm these tables appear under the `public` schema:
   - `app_config` (should contain 5 config rows: `xp_small`, `xp_normal`, `xp_difficult`, `xp_weekly_challenge`, `xp_per_level`)
   - `achievements` (should contain 8 starter badges)
   - `profiles`, `user_settings`, `missions`, `mission_completions`, `user_progress`, `weekly_challenges`, `xp_transactions`, `user_achievements`
3. Click any table → verify the **RLS Enabled** shield/badge is active (in **Authentication → Policies**, every user-owned table should show `auth.uid()` policies).

## 7. How to Verify the Database Connection (Phase 3)
Once Phase 3 wires up `supabase-client.js` and `login.html`:
1. Open the app via a local server (for example `npx serve .` or VS Code Live Server).
2. Register a test user account.
3. Check **Table Editor → profiles**, **user_settings**, and **user_progress** in Supabase — a row should appear automatically for your new user!
4. Confirm in browser DevTools Console that there are zero connection or CORS errors.
