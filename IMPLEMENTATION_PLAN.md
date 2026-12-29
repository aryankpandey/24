# Project 24 — Master Implementation Plan

**Status:** Phase 1 Deep Audit Complete — **Awaiting Final Approval to Start Phase 2**  
**Golden Rule:** Work strictly phase by phase. Do not execute SQL or modify the remote database without explicit approval.

---

## Confirmed Scope & Decisions

- **Tool 01 name:** Keep **Year Tracker** (`year-tracker.html`).
- **Menu structure:** Keep hamburger menu links (`About Us`, `Contact Us`, `Try More Tools`, `Settings`) and replace **Life Moments** with **DayQuest** as Tool 05 inside `tools.html`.
- **Database state:** **No** existing Supabase project or remote user data to preserve.
- **Legacy monetization removal (Phase 5):** Approved deleting `admin.html`, `admin.js`, `icons/upi-qr.png`, and `storage-service.js` after cleaning up all references.
- **Auth boundary:** Core Project 24 (24-hour countdown, Year Tracker, Date & Time Countdown, About, Contact, free themes) remains **public and offline-first**. Login is required only for **DayQuest**, **Profile**, and cloud-synced settings.

---

## Architecture Decision: Static HTML + Supabase (No Build System)

Because Project 24 is plain **HTML5 / CSS3 / Vanilla JS** with no bundler, `package.json`, or backend server:
- We will load `@supabase/supabase-js` v2 via a single shared `supabase-client.js` using a pinned CDN URL — **zero build step, zero Node server, zero Vite/Next.js migration**.
- **Security model:** Only the **Project URL** and **Publishable (`anon`) Key** go into `supabase-config.js` (safe in browser code **only because RLS with `auth.uid()` protects every user table**). Secret/service-role keys and database passwords are NEVER placed in frontend files or committed to Git.
- **Offline safety:** All Supabase imports/calls will be guarded so the 24-hour countdown, Year Tracker, Countdown, and free themes continue working seamlessly even without internet or when Supabase is unreachable.
- **Static env files:** `.env.example` (placeholders only, for documentation/CLI) and `.gitignore` will be added in Phase 2, with a clear note explaining why static HTML reads `supabase-config.js` rather than `.env`.

---

## Proposed Database Schema (Phase 2 Local SQL — NOT Executed Yet)

Replaces the legacy monetization schema in `supabase-schema.sql` with a clean, strict-RLS PostgreSQL schema for **Auth + Settings + DayQuest**:

| Table | Purpose | Key Columns & RLS |
|---|---|---|
| `profiles` | User profile linked to `auth.users` | `id` (PK, FK → `auth.users.id`), `display_name`, `avatar_url`, `created_at`, `updated_at`. Auto-created via signup trigger. RLS: user reads/updates own row only. |
| `user_settings` | Synced app preferences | `id`, `user_id` (UNIQUE, FK → `auth.users.id`), `timezone`, `preferred_theme` (`'dark' \| 'white' \| 'purple'`), `notification_preferences` (JSONB), `created_at`, `updated_at`. RLS: user CRUD own row only. |
| `missions` | DayQuest daily missions & side quests | `id`, `user_id`, `title`, `description`, `mission_type` (`'daily' \| 'side_quest'`), `category` (`personal \| study \| work \| health \| household \| finance \| other`), `priority` (`low \| medium \| high`), `xp_value` (10 / 20 / 40), `status` (`pending \| completed`), `due_at`, `created_at`, `updated_at`, `completed_at`. RLS: user CRUD own rows only. |
| `mission_completions` | Prevents duplicate XP awards | `id`, `user_id`, `mission_id` (UNIQUE), `xp_awarded`, `completed_at`. RLS: user reads own rows; **inserts via trusted RPC only**. |
| `user_progress` | XP, level, streaks & Recovery Mode | `id`, `user_id` (UNIQUE), `total_xp`, `current_level`, `current_streak`, `longest_streak`, `last_activity_date`, `recovery_active`, `updated_at`. RLS: user reads own row; **updates via trusted RPC only**. |
| `xp_transactions` | Immutable XP ledger | `id`, `user_id`, `mission_id`, `challenge_id`, `amount`, `reason`, `created_at`. RLS: user reads own rows; **inserts via trusted RPC only**. |
| `achievements` | Master badge catalog | `id`, `code` (UNIQUE), `name`, `description`, `icon`, `xp_reward`. RLS: readable by authenticated users; no client writes. |
| `user_achievements` | Unlocked badges per user | `id`, `user_id`, `achievement_id` (UNIQUE pair), `unlocked_at`. RLS: user reads own rows; **inserts via trusted RPC only**. |
| `weekly_challenges` | Weekly goals & progress | `id`, `user_id`, `title`, `description`, `target_count`, `current_count`, `starts_at`, `ends_at`, `status`, `created_at`. RLS: user CRUD own rows; **completion XP via trusted RPC only**. |

**Trusted Postgres RPC Functions (Anti-Cheat XP):**
- `complete_mission(p_mission_id UUID)` — verifies ownership via `auth.uid()`, prevents duplicate completion, awards 10/20/40 XP, updates level + streak (with friendly Recovery Mode), writes `xp_transactions`, and unlocks earned badges atomically.
- `complete_weekly_challenge(p_challenge_id UUID)` — verifies ownership & target progress, awards 100 XP (configurable), prevents duplicate awards.

---

## Phase-by-Phase Execution Plan

### ✅ Phase 1 — Deep Project Audit *(COMPLETE)*
- Audited all 24 repo files and git history (`c486a62`), including deep line-by-line checks of `supabase-schema.sql`, `theme-manager.js`, `settings.js`, `tools.html`, `admin.js`, `storage-service.js`, `sw.js`, and all 99 hardcoded color lines in `style.css`.
- Updated `PROJECT_AUDIT.md`, `IMPLEMENTATION_PLAN.md`, and created `PROJECT_STRUCTURE.md`.
- **Zero app files modified. Zero SQL executed. Zero files deleted.**

### ⏸️ Phase 2 — Database Preparation *(Waiting for Approval)*
- Create `supabase/migrations/001_initial_schema.sql` locally (do not execute remotely).
- Create `.env.example` (placeholders only) and `.gitignore`.
- Create beginner-friendly guides:
  - `DATABASE_SETUP.md` (creating Supabase project, finding URL & publishable key, running SQL, verifying tables)
  - `AUTH_SETUP.md` (email auth, redirect URLs, password reset)
  - `ENVIRONMENT_SETUP.md` (URL vs Publishable Key vs Secret/Service Role Key vs DB Password, static HTML config pattern)
- **Stop and wait** until you create your Supabase project and approve Phase 3.

### Phase 3 — Database & Authentication
- After you confirm Supabase is created and approve executing the migration, verify schema & RLS isolation.
- Create `supabase-client.js` and `auth.js`.
- Create `login.html` (Register, Login, Forgot Password, Reset Password) and `profile.html` (profile details, display name edit, logout).
- Add auth-aware `Profile` / `Sign In` link cleanly in the hamburger menu while keeping core pages public & offline-first.
- Test registration, login, logout, password recovery, session persistence, and RLS isolation.

### Phase 4 — Hamburger Menu / Try More Tools Modification
- Update `tools.html` ("Try More Tools") to exact order:
  1. **Year Tracker** (`year-tracker.html`) — preserved
  2. **Date & Time Countdown** (`countdown.html`) — preserved
  3. **Goal Reminder** (`goal-reminder.html`) — Coming Soon preserved
  4. **Focus Mode** (`focus-mode.html`) — Coming Soon preserved
  5. **DayQuest** (`dayquest.html`) — replaces Life Moments with quest/game icon
- Remove `life-moments.html` from `tools.html` and `sw.js`, and delete the placeholder file cleanly.
- Verify navigation on desktop and mobile.

### Phase 5 — Paid Theme Removal & Global Theme Fix
- Delete approved legacy files: `admin.html`, `admin.js`, `icons/upi-qr.png`, `storage-service.js`.
- Clean `settings.html`, `settings.js`, `theme-manager.js`, and `sw.js` (remove paid themes, UPI QR, payment/transfer modals, device ID box, `storage-service.js` imports).
- Keep all **3 free themes**: **Dark**, **White**, **Purple** (fix White preview `#f7f7f8` consistency).
- **Fix all 99 hardcoded color lines in `style.css`** to use CSS variables (`var(--card-bg)`, `var(--card-border)`, `var(--overlay-bg)`, `var(--button-bg)`, `var(--text-primary)`, etc.).
- Fix countdown urgency colors (`state-tense`, `state-urgency`) so they remain crisp and readable on the **White** theme, and replace `document.body.className = ''` with safe `classList.remove(...)`.
- Move `theme-manager.js` **above** `style.css` in every HTML `<head>` to eliminate FOUC.
- Sync `preferred_theme` with `user_settings` when logged in, and `localStorage` when logged out.
- Update `sw.js` (bypass `*.supabase.co`, bump cache version, remove deleted assets).

### Phase 6 — DayQuest Implementation
- Build `dayquest.html` and `dayquest.js` inside Project 24's shell and global theme system (protected route: prompts login if signed out).
- Features:
  - Daily missions (CRUD, categories, priorities, deadlines, descriptions, search & filters)
  - Side quests (built-in ideas + custom creation)
  - Weekly challenges (create, track progress, complete)
  - Gamification (XP 10/20/40/100 via Postgres RPC, levels, streaks, achievement badges, progress bars, completion animations, weekly stats)
  - Friendly **Recovery Mode** for missed days
  - Clean DayQuest dashboard (today's missions, pending/completed counts, XP, level, streak, weekly progress, recent achievements, quick create)

### Phase 7 — Integration & Testing
- Verify menu order, all 5 tools, auth flows, RLS isolation, DayQuest CRUD & duplicate-XP prevention, global free themes across every page, countdown accuracy/DST/midnight rollover, and offline PWA caching.
- Write `TESTING_REPORT.md` listing real passed, failed, and untested items.

### Phase 8 — Production Readiness
- Verify no broken links, dead files, console errors, or exposed secrets.
- Confirm Supabase Auth Site URL & Redirect URLs for `https://24-tau.vercel.app/` and localhost.
- Write `DEPLOYMENT_GUIDE.md`.
- Wait for your explicit approval before deploying.
