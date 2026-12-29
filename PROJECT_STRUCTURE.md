# Project 24 — Current Project Structure

**Snapshot Date:** 2026-12-29 (commit `c486a62`)  
This document maps every file currently in the repository and notes its role and planned phase.

---

## 1. Current Directory Tree

```text
d:\PROJECTS\24\
├── index.html              # Primary 24-hour countdown homepage
├── about.html              # About 24 page
├── contact.html            # Creator / Contact links page
├── tools.html              # "Try More Tools" directory (currently 5 tools)
├── year-tracker.html       # Tool 01 — Year Tracker (functional)
├── countdown.html          # Tool 02 — Date & Time Countdown (functional)
├── goal-reminder.html      # Tool 03 — Goal Reminder (Coming Soon placeholder)
├── focus-mode.html         # Tool 04 — Focus Mode (Coming Soon placeholder)
├── life-moments.html       # Tool 05 — Life Moments (placeholder -> replace with DayQuest in Phase 4)
├── settings.html           # Settings page (free + paid themes, UPI modal, device box)
├── admin.html              # Legacy paid-theme admin dashboard (remove in Phase 5)
│
├── script.js               # Main 24-hour countdown engine + hamburger menu + back navigation
├── tools.js                # Logic for Year Tracker and Date & Time Countdown
├── utils.js                # Date/time helper functions (ES module used by tools.js)
├── theme-manager.js        # Central theme catalog & data-theme manager (6 themes currently)
├── settings.js             # Settings page UI logic (themes + UPI payment + device transfer)
├── admin.js                # Legacy admin dashboard JS (hardcoded passcode '24admin')
├── storage-service.js      # Legacy IndexedDB monetization storage & device ID
├── supabase-config.js      # Empty Supabase config placeholder
├── supabase-schema.sql     # Legacy monetization SQL schema (not connected)
│
├── style.css               # Global stylesheet (1822 lines; contains hardcoded dark colors)
├── sw.js                   # Service Worker (cache name: 24-cache-v6)
├── manifest.json           # PWA manifest
├── README.md               # Original Project 24 overview
│
└── icons/
    ├── icon-192.svg        # PWA icon 192x192
    ├── icon-512.svg        # PWA icon 512x512
    └── upi-qr.png          # Legacy UPI QR code image (remove in Phase 5)
```

---

## 2. How Pages & Scripts Connect

```text
All user-facing HTML pages load:
  <head>
    style.css
    theme-manager.js        # Sets <html data-theme="..."> from localStorage
    supabase-config.js      # Currently empty config
    storage-service.js      # Currently creates P24-... device ID & IndexedDB
  <body>
    header (logo + hamburger #menuBtn)
    #menuOverlay (About Us, Contact Us, Try More Tools, Settings)
    page content
    footer
    script.js               # Runs countdown (if #countdown exists) + menu + back nav
    sw.js registration      # Offline cache

Additional page-specific scripts:
  year-tracker.html  -> tools.js (imports utils.js)
  countdown.html     -> tools.js (imports utils.js)
  settings.html      -> settings.js
  admin.html         -> admin.js
```

---

## 3. Target Structure (After All Approved Phases)

*(Planned — NOT created yet)*

```text
d:\PROJECTS\24\
├── index.html                    # Main 24-hour countdown (unchanged core purpose)
├── about.html                    # Preserved
├── contact.html                  # Preserved
├── tools.html                    # Try More Tools: 1. Year Tracker, 2. Countdown, 3. Goal Reminder, 4. Focus Mode, 5. DayQuest
├── year-tracker.html             # Preserved
├── countdown.html                # Preserved
├── goal-reminder.html            # Preserved (Coming Soon)
├── focus-mode.html               # Preserved (Coming Soon)
├── dayquest.html                 # NEW (Phase 6) — Tool 05 replacing Life Moments
├── login.html                    # NEW (Phase 3) — Supabase Auth (Login, Register, Forgot/Reset Password)
├── profile.html                  # NEW (Phase 3) — User profile & account settings
├── settings.html                 # Free themes only (Dark, White, Purple) + global sync
│
├── supabase/
│   └── migrations/
│       └── 001_initial_schema.sql # NEW (Phase 2) — Profiles, settings, DayQuest tables, RLS, XP RPC
│
├── script.js                     # Preserved countdown + menu + auth-aware nav state
├── tools.js                      # Preserved
├── utils.js                      # Preserved
├── theme-manager.js              # Global free-theme manager (local + Supabase sync)
├── settings.js                   # Free theme selection UI only
├── supabase-config.js            # Safe public URL + publishable key config (no secrets)
├── supabase-client.js            # NEW (Phase 3) — Single shared Supabase client instance
├── auth.js                       # NEW (Phase 3) — Auth helpers (login, signup, reset, session)
├── dayquest.js                   # NEW (Phase 6) — Missions, side quests, weekly challenges, XP, recovery
│
├── style.css                     # Fixed global theme variables (no hardcoded dark colors on UI)
├── sw.js                         # Updated cache list + network-first for Supabase API
├── manifest.json                 # PWA manifest
├── .env.example                  # NEW (Phase 2) — Placeholder env vars for reference/CLI
├── .gitignore                    # NEW (Phase 2) — Ignores .env and sensitive files
└── icons/
    ├── icon-192.svg
    └── icon-512.svg
```
