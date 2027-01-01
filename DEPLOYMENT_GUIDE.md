# Project 24 — Production Deployment Guide (Phase 8)

> **Status:** Production-ready locally. **Nothing has been deployed or pushed to GitHub automatically.** Follow the steps below whenever you are ready to go live.

---

## 1. Pre-Deployment Checklist

Before pushing to GitHub / Vercel:

1. **Verify `supabase-config.js`:**
   - Contains only your **Project URL** (`https://...supabase.co`) and **Publishable (`sb_publishable_...` / `anon`) Key** (one copy, never duplicated).
   - Never contains a `service_role` key, `sb_secret_` key, or database password.
2. **Verify Supabase Database Migration:**
   - Confirm you ran [supabase/migrations/001_initial_schema.sql](supabase/migrations/001_initial_schema.sql) in Supabase **SQL Editor**.
   - Confirm in **Table Editor** that all 10 tables exist (`app_config`, `achievements`, `profiles`, `user_settings`, `missions`, `mission_completions`, `user_progress`, `weekly_challenges`, `xp_transactions`, `user_achievements`) and **RLS is enabled on every table**.
3. **Verify Supabase Auth URLs (Critical for Password Reset & Confirm Emails):**
   - Open **Supabase Dashboard → Authentication → URL Configuration**.
   - Set **Site URL:**
     ```text
     https://24-tau.vercel.app
     ```
   - Add **Redirect URLs:**
     ```text
     https://24-tau.vercel.app/login.html
     https://24-tau.vercel.app/dayquest.html
     https://24-tau.vercel.app/profile.html
     ```
   - Click **Save**.
4. **Confirm Email Verification Setting:**
   - In **Authentication → Sign In / Providers → Email**, make sure **Confirm email** is turned **ON** for production (if you turned it off during testing).
5. **Confirm Secret Hygiene:**
   - Run `git status` — confirm no `.env` file is staged or present.
   - `.gitignore` is already configured to block `.env`, keys, and logs.
6. **Optional cleanup:**
   - The legacy [supabase-schema.sql](supabase-schema.sql) file in the root is unused and superseded by `supabase/migrations/001_initial_schema.sql`. You can delete it manually later if you want a tidier root folder.

---

## 2. How to Deploy to Vercel (Static HTML — No Build Step)

Project 24 is already hosted on Vercel from GitHub (`https://github.com/aryankpandey/24.git` → `https://24-tau.vercel.app/`).

1. **Review your changes locally:**
   ```powershell
   git status
   ```
2. **Commit and push to `main`** (only when you are ready):
   ```powershell
   git add -A
   git commit -m "Upgrade Project 24: DayQuest, Supabase Auth, free global themes"
   git push origin main
   ```
3. **Vercel settings (if ever re-creating the project):**
   - **Framework Preset:** `Other`
   - **Build Command:** *(leave empty)*
   - **Output Directory:** `.` *(or leave empty)*
   - **Environment Variables:** Not required for runtime (this static site reads only the public `supabase-config.js` values protected by RLS).

---

## 3. Service Worker & Cache Behavior After Deploy
- `sw.js` is set to cache version **`24-cache-v10`** with `skipWaiting()` and `clients.claim()`.
- Same-origin HTML/CSS/JS uses **network-first with cache fallback**, so returning users receive updates immediately when online and still have full offline access.
- `.supabase.co` and `cdn.jsdelivr.net` requests always **bypass the cache** (network-only).
- Whenever you deploy future updates to cached files, bump `CACHE_NAME` in `sw.js` (e.g., `24-cache-v11`).

---

## 4. Post-Deployment Live Smoke Test
After Vercel finishes deploying `https://24-tau.vercel.app/`:

- [ ] Homepage 24-hour countdown ticks accurately with local date and timezone.
- [ ] Hamburger menu opens `About Us`, `Contact Us`, `Try More Tools`, `Settings`, and `Sign In`.
- [ ] **Try More Tools** shows exact order: `Year Tracker`, `Date & Time Countdown`, `Goal Reminder (Coming Soon)`, `Focus Mode (Coming Soon)`, `DayQuest`.
- [ ] Switching **Dark**, **White**, and **Purple** in Settings updates **every** page globally (including menu, inputs, cards, countdown urgency colors, and DayQuest) and survives refresh.
- [ ] Register a test user, confirm email, sign in, open `profile.html` (check display name save), sign out, and test Forgot Password.
- [ ] Open `dayquest.html`: create/edit/complete a Daily Mission, add a Side Quest, create/complete a Weekly Challenge, verify XP/Level/Streak/Badges update, and confirm double-clicking does not grant duplicate XP.
- [ ] Test RLS isolation with a second account (User B must not see User A's missions or XP).
- [ ] Turn off Wi-Fi/data and verify the 24-hour countdown, Year Tracker, Date & Time Countdown, and free themes still work offline.

---

## 5. Rollback Plan (If Needed)
If anything unexpected happens after deploying:
1. Open your **Vercel Dashboard → Deployments**.
2. Click the `...` menu on the previous working deployment and choose **Instant Rollback**.
3. No existing user data in Supabase is deleted by rolling back frontend files.
