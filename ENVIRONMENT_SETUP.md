# Project 24 — Environment Variables & Security Guide

---

## 1. Key Difference: Static HTML vs. Vite / Next.js
Project 24 is a **plain static HTML/CSS/Vanilla JS app** with **no build tool** (`no package.json`, no Vite, no Next.js).

- In Vite/Next.js, `.env` values like `VITE_SUPABASE_URL` or `NEXT_PUBLIC_SUPABASE_URL` get bundled into JavaScript during a build step.
- In a **static HTML site**, the browser **cannot read `.env` files**.
- Therefore:
  - `.env.example` exists in this repo as a **template & reference** (for documentation, Supabase CLI, or any future build step).
  - The browser loads **only the two PUBLIC values** from `supabase-config.js` (`url` and `anonKey` / publishable key).
  - `.gitignore` blocks any real `.env` files from being committed to Git.

---

## 2. Understanding the 4 Supabase Values (Beginner Guide)

| Name | Example Shape | Safe in Browser / Git? | Purpose |
|---|---|---|---|
| **Project URL** | `https://xyzcompany.supabase.co` | **Yes (Public)** | Address of your Supabase backend API |
| **Publishable Key** *(formerly `anon` key)* | `sb_publishable_...` or `eyJ...` | **Yes (Public — ONLY with RLS enabled)** | Lets the browser talk to Supabase under strict Row Level Security rules |
| **Secret Key** *(formerly `service_role` key)* | `sb_secret_...` or `eyJ...` | **NO — NEVER expose** | Bypasses all security/RLS. Server-only! Never put in HTML/JS or chat |
| **Database Password** | Random strong password | **NO — NEVER expose** | Direct PostgreSQL admin password. Keep in your password manager only |

---

## 3. Rules to Always Follow
1. **Only put `Project URL` and `Publishable (anon) Key`** in `supabase-config.js`.
2. **Never commit `.env`** (already protected by `.gitignore`).
3. **Never share secret keys or database passwords** in chat, screenshots, or GitHub commits.
4. **Always keep RLS enabled** on every table in Supabase — the Publishable Key is only safe because PostgreSQL checks `auth.uid()` on every query.
5. If a secret key or password is ever accidentally leaked, **immediately rotate/reset it** inside the Supabase dashboard (**Project Settings → API Keys** or **Database → Reset database password**).
