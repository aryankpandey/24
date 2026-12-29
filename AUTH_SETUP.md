# Project 24 — Supabase Authentication Setup Guide

Project 24 will use **Supabase Auth** (built into your Supabase project) for secure login, registration, logout, session persistence, and password recovery. **No custom passwords will ever be stored in our own tables.**

---

## 1. Enable Email Authentication
1. Open your project at [https://supabase.com/dashboard](https://supabase.com/dashboard).
2. In the left sidebar, click **Authentication** → **Sign In / Providers** (or **Providers**).
3. Make sure **Email** is **Enabled** (it is usually enabled by default).
4. Recommended beginner setting while testing locally:
   - You can keep **Confirm email** enabled (more secure; users click a confirmation link) — just remember to check your inbox/spam during testing.
   - Or temporarily turn it off during quick local testing and turn it **back on before production**.

## 2. Configure Site URL & Redirect URLs (Required for Password Reset & Email Links)
1. Go to **Authentication** → **URL Configuration**.
2. Set **Site URL** to your live website URL:
   ```text
   https://24-tau.vercel.app
   ```
3. Under **Redirect URLs**, click **Add URL** and add:
   ```text
   https://24-tau.vercel.app/login.html
   https://24-tau.vercel.app/dayquest.html
   http://localhost:3000/login.html
   http://localhost:5500/login.html
   http://127.0.0.1:5500/login.html
   ```
   *(Adjust the localhost port to match whatever local server you use.)*
4. Click **Save**.

## 3. How Authentication Works in Project 24 (Phase 3)
- **Public & offline-first pages (NO login required):**
  - `index.html` (main 24-hour countdown)
  - `year-tracker.html` (Year Tracker)
  - `countdown.html` (Date & Time Countdown)
  - `goal-reminder.html` / `focus-mode.html` (Coming Soon)
  - `about.html`, `contact.html`, `tools.html`, `settings.html` (free themes saved locally)
- **Protected / account pages (login required):**
  - `dayquest.html` (missions, side quests, weekly challenges, XP, streaks, achievements)
  - `profile.html` (display name, email info, logout)
  - Cloud sync of `preferred_theme` in `settings.html` (saves to `user_settings` when logged in, and `localStorage` when logged out)

## 4. Password Reset Flow
1. On `login.html`, user clicks **Forgot password?**, enters their email, and submits.
2. Supabase sends a secure recovery email linking back to `login.html`.
3. `login.html` detects the recovery session and shows a **Set New Password** form.
4. No passwords are ever stored or handled by custom backend code.

## 5. How User Data Isolation Works (RLS)
Every user gets a unique ID (`auth.uid()`). All DayQuest and settings tables enforce PostgreSQL **Row Level Security** policies like:
```sql
USING (auth.uid() = user_id)
WITH CHECK (auth.uid() = user_id)
```
This guarantees **User A can never read, edit, or delete User B's missions, settings, or XP**, even if they inspect the browser code.
