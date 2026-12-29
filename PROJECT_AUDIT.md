# Project 24 — Phase 1 Deep Audit Report

**Audit Date:** 2026-12-29  
**Repository:** `https://github.com/aryankpandey/24.git` (branch `main`, commit `c486a62`)  
**Phase Status:** Phase 1 Deep Inspection Complete (**Read-Only — No application code, database, or files modified**)

---

## 1. Confirmed Decisions from Project Owner

| # | Question | Confirmed Answer |
|---|---|---|
| 1 | Tool 01 name (`Ear Tracker` vs `Year Tracker`) | Keep named **Year Tracker** (`year-tracker.html`) |
| 2 | Menu structure | Keep existing hamburger menu (`About Us`, `Contact Us`, `Try More Tools`, `Settings`) and replace **Life Moments** with **DayQuest** as Tool 05 inside `tools.html` |
| 3 | Existing Supabase project / user data | **No** existing Supabase project or remote user data to preserve |
| 4 | Delete legacy monetization files in Phase 5 | **Yes** (`admin.html`, `admin.js`, `icons/upi-qr.png`, `storage-service.js`) after cleaning references |
| 5 | Login scope | **Core Project 24 stays usable without login & offline** (24-hour countdown, Year Tracker, Date & Time Countdown, About, Contact, free themes). Login required only for **DayQuest**, **Profile**, and cloud-synced preferences |

---

## 2. Executive Summary

Project 24 is a **plain static HTML5 + CSS3 + Vanilla JavaScript PWA** (no React/Vue/Next.js/Vite, no `package.json`, no build step). The deep inspection of all 8 requested files confirms:

- **Database schema (`supabase-schema.sql`)** contains **only legacy paid-theme monetization tables** — **zero** user authentication, profile, settings, or DayQuest tables, and **no** live database or user data is connected (`supabase-config.js` is empty).
- **Theme catalog (`theme-manager.js`)** defines exactly **3 free themes** (`Dark`, `White`, `Purple`) and **3 paid themes** (`Neon`, `Deep Blue`, `Light Blue`).
- **Global theme bug root cause:** `style.css` has **99 lines with hardcoded colors / `color-scheme: dark`** outside the `[data-theme]` token blocks, causing menus, cards, inputs, buttons, badges, modals, and countdown urgency states to stay dark even when `White` or `Purple` is selected. Plus, `style.css` loads before `theme-manager.js` in every HTML file, and `sw.js` serves strictly cache-first.
- **Hamburger menu & Try More Tools (`tools.html`)** are cleanly separated, and **Year Tracker** is confirmed as Tool 01.
- **Life Moments (`life-moments.html`)** is an isolated static placeholder with zero dependencies or user data.
- **Legacy `admin.js` and `storage-service.js`** are purely local/client-side (hardcoded plaintext passcode `'24admin'` in `admin.js:47`, IndexedDB-only storage in `storage-service.js`, and a broken UUID mismatch when posting to Supabase).

---

## 3. Complete Deep Inspection of the 8 Requested Files

### 3.1 `supabase-schema.sql` — Current Database Schema
Contains **6 legacy monetization tables** and **0 user/auth/DayQuest tables**. No Supabase project is connected, so **there is no live user data in PostgreSQL**.

| Table | Lines | Purpose | Notable Issues Found |
|---|---|---|---|
| `public.devices` | 9–14 | Stores random browser `device_id`, `user_agent`, timestamps | No link to `auth.users`; device-bound model only |
| `public.theme_catalog` | 17–36 | Seeds 3 free + 3 paid themes (`₹29`, `365` days) | Legacy paid-theme catalog |
| `public.payment_requests` | 39–51 | Stores UPI `utr`, `screenshot_url`, `status`, `amount` (`29`) | `id` is `UUID`, which **conflicts** with `storage-service.js` sending string `'req_...'` |
| `public.theme_entitlements` | 54–63 | Grants 1-year paid-theme access per `device_id` | `UNIQUE (device_id, theme_id, status)` **blocks storing multiple historical `revoked`/`expired` rows** for the same device + theme |
| `public.device_transfer_requests` | 66–76 | Tracks moving an entitlement from `old_device_id` to `new_device_id` | Tied to legacy monetization |
| `public.admin_audit_logs` | 79–87 | Records admin approve/reject/transfer actions | `performed_by` defaults to plain text `'admin'` |

**RLS Policy Audit (lines 97–117):**
- Every policy uses `WITH CHECK (true)` or `USING (true)` — **anyone with the anon key could read all devices, payment screenshots, entitlements, and transfer requests, or insert fake records**.
- `admin_audit_logs` has RLS enabled with zero policies (so it is unusable via anon client and has no admin auth role).
- No `auth.uid()` checks exist anywhere in the file.
- **Note:** `supabase-schema.sql` is NOT connected to any remote database and will be superseded in Phase 2 by a clean `supabase/migrations/001_initial_schema.sql` (not executed without approval).

---

### 3.2 `theme-manager.js` — Theme Catalog, Storage & Application
Exact theme catalog (`THEME_CATALOG`, lines 5–57):

| # | `id` | `name` | `type` | `price` | `durationDays` | `colors` (preview swatches) | Action |
|---|---|---|---|---|---|---|---|
| 1 | `dark` | **Dark** | `free` | `0` | — | `#050505`, `#1a1a1a`, `#e0e0e0` | **KEEP** |
| 2 | `white` | **White** | `free` | `0` | — | `#ffffff`, `#f0f0f0`, `#111111` | **KEEP** |
| 3 | `purple` | **Purple** | `free` | `0` | — | `#0d0714`, `#221235`, `#c77dff` | **KEEP** |
| 4 | `neon` | **Neon** | `premium` | `29` | `365` | `#04080e`, `#0f1f2e`, `#00f0ff` | **REMOVE (Phase 5)** |
| 5 | `deep-blue` | **Deep Blue** | `premium` | `29` | `365` | `#060b14`, `#132036`, `#4a9eff` | **REMOVE (Phase 5)** |
| 6 | `light-blue` | **Light Blue** | `premium` | `29` | `365` | `#0b151f`, `#1a2e42`, `#7dd3fc` | **REMOVE (Phase 5)** |

**How theme selection is currently stored and applied:**
1. Stored **only locally** in `localStorage` under key `p24_active_theme` (`STORAGE_KEY`, line 59). Defaults to `'dark'`.
2. On script load (line 86), `applyThemeToDOM(getStoredTheme())`:
   - Sets `<html data-theme="<id>">`.
   - Updates `<meta name="theme-color" content="<theme.colors[0]>">`.
3. `ThemeManager.setTheme(themeId)`:
   - For free themes: saves to `localStorage`, updates DOM, dispatches `p24-theme-changed`.
   - For paid themes: checks `StorageService.hasActiveEntitlement(themeId)` before applying.
4. On `DOMContentLoaded` (lines 153–155), `validateActiveTheme()` checks if a selected paid theme still has an active IndexedDB entitlement; otherwise falls back to `'dark'`.
5. **No Supabase / account sync exists yet** — logging in on a second device would not carry the theme preference.
6. **Minor inconsistency found:** `white` theme preview uses `colors[0]: '#ffffff'`, while `style.css` line 25 sets `--bg-color: #f7f7f8` and `--card-bg: #ffffff`.

---

### 3.3 `settings.js` — Settings Page Logic
- **Device ID display & copy** (lines 36–53): reads `StorageService.getDeviceId()`, displays in `#deviceIdDisplay` and `#payDeviceIdDisplay`.
- **UPI ID copy** (lines 56–65): copies hardcoded `aryanpandey7161-1@oksbi`.
- **Theme grid renderer (`renderThemes()`, lines 68–174):**
  - Renders all 6 themes into `#themesGrid` with mini 24-hour previews.
  - Free themes show `FREE` badge + `Apply Theme` button (or `Active`).
  - Paid themes show `₹29 / YEAR` + `Unlock · ₹29` button (or `UNLOCKED` + expiry countdown).
- **Payment submission (`#paymentForm`, lines 270–315):**
  - Requires `utr` (min 6 chars) and screenshot file (`<= 5MB`, base64 DataURL).
  - Opens UPI deep link `upi://pay?pa=aryanpandey7161-1@oksbi&pn=ARYAN%20PANDEY&am=29&cu=INR&tn=...` (lines 222–228).
  - Submits to `StorageService.submitPaymentRequest()`.
- **User payment status list (`renderUserRequests()`, lines 177–207):** displays pending/approved/rejected requests for this device.
- **Device transfer modal (`#transferForm`, lines 332–391):** lets users request transferring an entitlement to another `P24-...` ID.
- **Legacy coupling:** `settings.js` calls `window.StorageService` heavily — in Phase 5, we will strip the payment/device/transfer code and keep only free-theme selection + toast notification + optional Supabase `user_settings` sync.

---

### 3.4 `tools.html` & Hamburger Menu Implementation
- **Hamburger Menu (`#menuOverlay`)**: Repeated as static HTML in all 10 user-facing pages (`index.html`, `about.html`, `contact.html`, `tools.html`, `year-tracker.html`, `countdown.html`, `goal-reminder.html`, `focus-mode.html`, `life-moments.html`, `settings.html`).
  - Contains 4 links: `About Us` (`about.html`), `Contact Us` (`contact.html`), `Try More Tools` (`tools.html`), `Settings` (`settings.html`).
  - Controlled by `script.js` lines 92–178: toggles `.active` on `#menuOverlay`, pushes history state for Android back button (`popstate`), handles Escape key and outside click, and closes without reloading if tapping the current page.
- **Try More Tools Directory (`tools.html`, lines 53–154):**
  - **Tool 01 — Year Tracker** (`year-tracker.html`, lines 54–74) — **CONFIRMED as the actual first tool.** Functional via `tools.js` + `utils.js`.
  - **Tool 02 — Date & Time Countdown** (`countdown.html`, lines 76–95) — Functional via `tools.js` + `utils.js`.
  - **Tool 03 — Goal Reminder** (`goal-reminder.html`, lines 97–115) — Coming Soon placeholder.
  - **Tool 04 — Focus Mode** (`focus-mode.html`, lines 117–135) — Coming Soon placeholder.
  - **Tool 05 — Life Moments** (`life-moments.html`, lines 137–153) — Coming Soon placeholder.
- **Life Moments Connections (Complete Repo Search):**
  - `tools.html:137` — `<a href="life-moments.html" class="tool-card">`
  - `sw.js:12` — `'./life-moments.html'`
  - `life-moments.html` itself — static HTML, no custom JS, no data storage, no shared components.
  - **Safe to replace** with `dayquest.html` in Phase 4.

---

### 3.5 `admin.js` — Legacy Admin Dashboard
- **Purpose:** Local-only UI (`admin.html` + `admin.js`) for reviewing UPI payment requests, viewing zoomed screenshots, approving/rejecting requests, viewing entitlements, approving device transfers, and reading audit logs.
- **Critical flaws found:**
  1. **Hardcoded plaintext passcode:** Line 47 defines `const ADMIN_PASS_HASH = '24admin';` (not even hashed!) and `admin.html:22` prints `(default: 24admin)` right in the input placeholder.
  2. **Insecure session flag:** Uses `sessionStorage.setItem('p24_admin_auth', 'true')` — trivially bypassed in DevTools.
  3. **Browser-local only:** Reads/writes exclusively to the admin browser's own IndexedDB (`p24_monetization_db`). It **never** communicates with Supabase or any real user's device.
  4. **Confirmed for deletion in Phase 5** (along with `admin.html`).

---

### 3.6 `storage-service.js` — Legacy Storage Service
- **Purpose:** Manages a random browser-local device ID (`localStorage['p24_device_id']` formatted `P24-<16 hex chars>`) and an IndexedDB database (`p24_monetization_db`, v1) with 4 stores: `payment_requests`, `entitlements`, `transfer_requests`, `audit_logs`.
- **Supabase sync issues found:**
  1. Line 104 only attempts a one-way `POST` to `/rest/v1/payment_requests` when submitting a request. It **never** fetches entitlements, approvals, rejections, or transfers back from Supabase.
  2. Sends a string ID (`'req_' + Date.now() + ...`) to a `UUID` column in `supabase-schema.sql`, which would fail at runtime.
  3. `approvePaymentRequest()` (line 205) does not guard against approving the same request twice.
  4. `submitTransferRequest()` (line 329) does not validate entitlement ownership or prevent duplicate pending transfers.
- **Security/Architecture note:** Entirely tied to the obsolete paid-theme system. **Confirmed for deletion in Phase 5** (and `<script src="storage-service.js">` will be removed from all 10 HTML pages and `sw.js`).

---

### 3.7 `sw.js` — Service Worker & PWA Caching
- **Current cache name:** `24-cache-v6` (line 1).
- **Pre-cached files (lines 2–28):** 25 URLs including legacy assets `./life-moments.html`, `./admin.html`, `./admin.js`, `./storage-service.js`, `./icons/upi-qr.png`.
- **Fetch handler (lines 55–61):** Strict **cache-first**: `caches.match(event.request).then(r => r || fetch(event.request))`.
- **Risks identified for Phase 3–6:**
  1. **API Caching Risk:** No bypass exists for external API calls (`*.supabase.co`, `/auth/v1/*`, `/rest/v1/*`). Supabase requests should ALWAYS be **network-only** so users never receive stale auth sessions or mission data.
  2. **Stale Asset / Theme Fix Risk:** Because `sw.js` has no `skipWaiting()` / `clients.claim()` and serves cached CSS/JS first, users with an older SW may keep seeing the old hardcoded dark `style.css` until all tabs are closed. We must bump the cache version on every release and consider network-first (with cache fallback) for HTML/CSS/JS while keeping full offline availability.
  3. **Install failure risk:** If a deleted file (like `life-moments.html` or `upi-qr.png`) stays listed in `urlsToCache`, `cache.addAll()` fails completely and breaks the entire Service Worker install! Every file removal must update `urlsToCache` in the same step.

---

### 3.8 `style.css` — Why Themes Do Not Apply Globally (Exact Line Audit)
A full automated scan of `style.css` (1822 lines) found **99 lines with hardcoded colors / `color-scheme: dark`** outside the `:root / [data-theme]` token blocks (lines 3–118). Key affected selectors:

| Selector / Area | Lines | Hardcoded Value(s) | Effect on White / Purple Theme |
|---|---|---|---|
| `.back-btn:hover` | 179 | `#1a1a1a` | Black hover box on White theme |
| `body.state-tense .countdown` | 248 | `#f5e6e6` | Nearly invisible white-ish countdown on White theme |
| `body.state-urgency .countdown` | 251 | `#ffcccc` | Very low-contrast pale pink on White theme |
| `.menu-overlay` | 291 | `rgba(5, 5, 5, 0.95)` | Always dark overlay (ignores `var(--overlay-bg)`) |
| `.menu-content` | 309, 315 | `#111`, `#333` | Always dark menu modal (ignores `var(--card-bg)`) |
| `.tabs` | 342 | `#333` | Hardcoded border |
| `.menu-nav-link:hover` / `.active` | 395, 400 | `#1a1a1a` | Dark pill behind dark text on White theme |
| `.creator-name` | 430–431 | `#ffffff !important` | **Invisible white text** on White theme (Contact page) |
| `.social-links a` | 450–459 | `#1a1a1a`, `#222`, `#444` | Always dark buttons |
| `.preset-btn` | 577–592 | `#1a1a1a`, `#333`, `#222`, `#555` | Always dark buttons (Countdown page) |
| `.input-group input` | 618–628 | `#111`, `#333`, `color-scheme: dark` | Always dark inputs & dark picker icons on White theme |
| `.reset-btn` | 659, 673 | `#333`, `#555` | Dark borders |
| `.progress-bar-wrapper` | 698 | `#1a1a1a` | Always dark track (Year Tracker) |
| `.tool-divider` | 723 | `#333` | Hardcoded divider |
| `.tool-card` & `.tool-card-icon` & `.tool-card-arrow` | 787–849 | `#111`, `#222`, `#181818`, `#383838`, `#1a1a1a`, `#282828`, `#444` | Entire Try More Tools directory stays dark |
| `.placeholder-card` & `.placeholder-badge` | 898–916 | `#111`, `#222`, `#1a1a1a`, `#282828` | Goal Reminder & Focus Mode stay dark |
| `.settings-section` & `.settings-badge` & `.theme-card` | 966–1046 | `#111`, `#222`, `#1f1f1f`, `#333`, `#181818`, `#2e2e2e`, `#777` | Entire Settings page stays dark |
| Paid-theme / Payment modal / Admin styles | 1107–1799 | `#1a1a1a`, `#111111`, `#161616`, `#ffffff`, etc. | To be deleted cleanly in Phase 5 |

**Additional CSS / HTML load-order findings:**
- In **all 11 HTML files**, `<link rel="stylesheet" href="style.css">` appears at line 7–8, while `<script src="theme-manager.js">` loads at line 11–14. Moving `theme-manager.js` **above** `style.css` ensures `<html data-theme="...">` is already set before CSS evaluates, eliminating initial flash.
- `style.css` line 138 applies `transition: color 1s ease, background-color 1s ease;` on `body`, which makes page-to-page navigation feel slightly sluggish if the default background flashes first.

---

## 4. Supabase Integration Strategy (No Build System, Static HTML)

Because Project 24 has **no bundler, no `package.json`, and no backend server**:
1. **Supabase JS SDK:** Load `@supabase/supabase-js@2` via a pinned CDN ESM URL (`https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm` or UMD script pinned to a specific version) inside a single shared `supabase-client.js` module — **no `npm install`, no Vite, no build step required**. *(Note: We will ensure graceful offline handling if the CDN is unreachable.)*
2. **Configuration:** Store **only** the public **Project URL** and **Publishable (`anon`) Key** in `supabase-config.js` (designed for client apps protected by strict RLS). Never put the `service_role` / secret key or database password in frontend code or Git.
3. **Environment variables:** Static HTML cannot read `.env` files at runtime in the browser. We will still create `.env.example` (placeholders only, for documentation and optional Supabase CLI / future build tools) and `.gitignore` (so no real `.env` file can ever be committed), and clearly explain both in `ENVIRONMENT_SETUP.md`.
4. **Offline resilience:** Wrap every Supabase call in safe checks (`if (!supabase)` / `try/catch`). If offline or unconfigured, the main 24-hour countdown, Year Tracker, Date & Time Countdown, and free themes continue working seamlessly with zero crashes.

---

## 5. Risks Identified (Countdown, PWA, Data & Security)

| Risk Area | Risk Description | Mitigation Plan |
|---|---|---|
| **Countdown / DST** | `getLocalMidnight()` uses `setHours(24,0,0,0)` (good), but `updateState()` wipes `document.body.className = ''` and urgency colors `#f5e6e6`/`#ffcccc` are unreadable on the White theme | Keep countdown logic intact and offline-first; switch urgency colors to theme-aware CSS variables; use `classList.remove(...)` instead of wiping `className` |
| **PWA Cache** | `sw.js` caches everything cache-first with no bypass for `*.supabase.co`, and stale `urlsToCache` entries break SW installation after deleting files | Bypass all `supabase.co` requests (network-only), bump cache version on each phase, use clean stale/network strategy for HTML/CSS/JS, remove deleted files from `urlsToCache` |
| **Theme FOUC / Partial Theme** | Hardcoded dark colors across 99 lines of `style.css` + `theme-manager.js` loading after `style.css` | Replace hardcoded colors with CSS variables in Phase 5 and move `theme-manager.js` before `style.css` on every page |
| **User Data Isolation** | Legacy `supabase-schema.sql` uses `USING (true)` (wide open) | Build fresh schema with `auth.uid()` RLS on every user table; verify User A cannot read/modify User B's rows |
| **XP Tampering / Duplicates** | Client-side XP updates could be spoofed via DevTools or awarded twice on double-click | Award XP exclusively via PostgreSQL RPC functions (`complete_mission`, `complete_weekly_challenge`) with `UNIQUE` constraints on `mission_completions` |
| **Legacy Secret Exposure** | `admin.js:47` exposes plaintext passcode `'24admin'` | Delete `admin.html` and `admin.js` in Phase 5 |
| **Duplicate HTML Menus** | The hamburger menu markup is copied in every HTML file (easy to drift out of sync) | Carefully update every HTML file together and verify with an automated check script in Phase 7 |
| **CDN Dependency Offline** | Loading `@supabase/supabase-js` from CDN fails when offline | Guard Supabase init so core offline features (countdown, Year Tracker, Countdown, free themes) never break when offline |

---

## 6. What Will Be Preserved Untouched

- Application name (**24**) and core identity ("You don't have 24 hours. You have what's left.")
- Main 24-hour countdown on `index.html` (offline-first, works without login)
- **Tool 01 — Year Tracker** (`year-tracker.html`) — preserved
- **Tool 02 — Date & Time Countdown** (`countdown.html`) — preserved
- **Tool 03 — Goal Reminder** (`goal-reminder.html`) — preserved as Coming Soon
- **Tool 04 — Focus Mode** (`focus-mode.html`) — preserved as Coming Soon
- **About Us** (`about.html`) and **Contact Us** (`contact.html`) — preserved
- All **3 free themes**: **Dark**, **White**, **Purple** — preserved
- PWA installability (`manifest.json`, `icons/icon-192.svg`, `icons/icon-512.svg`, `sw.js`)
