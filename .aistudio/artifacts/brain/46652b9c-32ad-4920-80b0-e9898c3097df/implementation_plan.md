# First-Time Admin Setup Wizard & Admin Authentication Fix

A streamlined onboarding and authentication flow for the Admin Studio so you can claim administrator access directly with your own email and custom password, eliminating "invalid email or password" errors caused by hidden starter credentials.

## User Review & Critical Decisions

> [!IMPORTANT]
> **Confirmed Preferences from Clarification:**
> - **Failing Screen:** Admin dashboard login (`/admin`).
> - **Root Cause Identified:** Trying to sign in with your own email and custom password when the database only recognized the seeded starter account (`admin@koraatelier.in`), compounded by silent credential-update state desyncs and missing inline error feedback.
> - **Chosen Solution:** Replace the forced starter login with an interactive **First-Time Admin Setup Wizard** that lets you configure your own email, name, and custom password directly on first visit.

- **Confirmed Decision 1 — First-Time Claim Flow**: On a fresh store (before setup is completed), `/admin` opens directly into a guided **Create Your Admin Account** setup view instead of rejecting your personal email on a standard login screen.
- **Confirmed Decision 2 — Security After Claiming**: Once your personal Admin account is created, the setup wizard permanently locks itself (`admin_setup_completed = 1`) and `/admin` transitions to a standard private Sign-In gate protected by your chosen email and password.
- **Recommended Default — Customer Email Conflict Handling**: If you already registered a customer account on `/account` using the same email you enter in the Admin Setup Wizard, completing the setup will safely upgrade/replace that entry with your new Admin password hash (so your personal email works cleanly in Admin Studio). Let us know if you would prefer blocking duplicate emails instead.

---

## 1. Overview & Core Concept

- **What It Does**: Detects whether the store owner has claimed Admin Studio yet. If unclaimed, presents a clean 2-step or unified Setup Wizard (Owner Identity & Credentials → Optional Store Brand/Support Confirmation) that registers your personal email and custom password in SQLite and signs you straight into the Admin Studio. Once claimed, `/admin` renders a hardened Sign-In screen with inline validation, show/hide password toggles, and reliable session synchronization.
- **Target Audience**: The store owner setting up the Kora Atelier storefront and managing products, Razorpay payments, and Shiprocket fulfillment.
- **Key Value**: Removes the friction of guessing or looking up hardcoded demo credentials, supports your real email from the very first screen, and ensures credential changes take effect immediately without stale session tokens.

---

## 2. User Experience & Visual Design

- **Key User Flows**:
  1. **Unclaimed Store (`/admin` Initial Visit)**:
     - App queries setup status on load while displaying a clean skeleton card.
     - If setup is not yet complete, the user sees **"Set Up Your Admin Studio"** with fields for Full Name, Admin Email, Password (with strength/length indicator and show/hide toggle), Confirm Password, and Store Brand Name.
     - Submitting calls the one-time setup endpoint, persists the hashed password and email, locks the setup gate, stores the fresh JWT in both `localStorage` and React auth state, and lands immediately inside the Admin Studio overview.
     - An optional subtle text link at the bottom ("Already configured? Switch to Sign In") lets returning owners toggle to login if needed, while a secondary fallback link lets developers use starter credentials only if explicitly desired before claiming.
  2. **Claimed Store (`/admin` Returning Visit)**:
     - Renders **"Admin Studio Sign In"** with Email, Password (with Eye/EyeOff visibility toggle), and an inline high-contrast alert banner if an invalid email/password or non-admin account error occurs (in addition to toast feedback).
     - Signing in as a regular customer displays a clear role notice with a quick action to sign out or switch accounts.
  3. **In-Dashboard Credential Updates**:
     - Inside Payments & Store settings, updating Admin Email or Password synchronizes the returned JWT token and `user` object directly into the global store context so the active session never goes stale.

- **Visual Identity & Theme**:
  - *Aesthetic Direction*: Sharp architectural minimalism matching the Kora Atelier brand identity — crisp flat surfaces, deliberate whitespace, and zero decorative clutter.
  - *Color Palette & Mood*: 60% clean neutral canvas (`#FAFAFA` / `#FFFFFF`), 30% structural hairline borders (`#E4E4E7` / `zinc-200`) and muted slate labels (`#71717A`), 10% high-contrast ink primary actions (`#09090B`) plus crimson (`#DC2626`) / emerald (`#16A34A`) status banners paired with explicit text labels and icons.
  - *Typography & Hierarchy*: `Outfit` display headings (`24px`–`28px` SemiBold, balanced wrapping), `DM Sans` form labels and guidance prose (`13px`–`15px`), and `JetBrains Mono` (`tabular-nums`) strictly for diagnostic codes or masked status confirmations.
  - *Component Styling & Layout*: Single-elevation bordered container (`max-w-lg`) centered comfortably in the viewport with generous outer/inner spacing, accessible `44px` height form inputs and buttons (`whitespace-nowrap shrink-0`), and zero pill badges or pseudo-technical prefixes.

- **Interactive Feedback & Motion**:
  - Instant client-side validation (matching passwords, minimum 6-character requirement, valid email format) before network submission.
  - Password visibility toggle buttons (`Eye` / `EyeOff`) with `aria-label` support on setup, sign-in, and credential-update inputs.
  - Inline error callouts directly inside the form card (using hairline border + subtle tinted surface, no thick left accent stripes) and smooth `150ms` opacity/transform state transitions.

---

## 3. Key Product Decisions & Trade-Offs

- **Decision 1 — One-Time Setup Flag vs. Open Admin Registration**
  - *Chosen Approach*: Track `admin_setup_completed` in `store_settings` (`'0'` initially until the owner completes the wizard or customizes admin credentials via environment secrets/API). Once `'1'`, the public setup endpoint returns `403` and cannot be re-run.
  - *Why*: Anyone visiting `/admin` on a public storefront must never be able to overwrite an existing owner's admin credentials after initial setup.
  - *Alternatives Considered*: Keeping an always-open "Reset Admin" button on the login page (rejected due to major security risk on live storefronts).

- **Decision 2 — Handling Pre-Seeded Starter Admin & Environment Secrets**
  - *Chosen Approach*: Allow startup initialization to set `admin_setup_completed = '1'` only if both `ADMIN_EMAIL` and `ADMIN_PASSWORD` environment variables are explicitly configured (or if an admin email other than the legacy starter email already exists). Also support updating email or password independently when partial env vars are supplied, and allow the First-Time Setup Wizard to cleanly replace the unclaimed starter admin row with the user's chosen email/password.
  - *Why*: Eliminates the situation where a user enters their own email (`sakthikishore1415@gmail.com`) and gets rejected by an unannounced placeholder admin account.
  - *Alternatives Considered*: Only documenting the starter password louder on screen (rejected because users naturally expect to use their own email and custom password).

- **Decision 3 — Context State Synchronization on Credential Change**
  - *Chosen Approach*: Expose an `updateSession(token, user)` helper in the global store context so both the Setup Wizard and the in-dashboard "Update Admin Email & Password" form update React state and `localStorage` atomically.
  - *Why*: Previously, updating credentials only wrote to `localStorage`, leaving the in-memory `token` and `user.email` outdated until a full page reload.

---

## 4. Technical Architecture & Data Strategy *(Technical Reference)*

- **Architecture & Data Flow**:
```
┌─────────────────────────────────────────────────────────────────────────┐
│                         Admin Gate (/admin)                             │
│                                                                         │
│  On Mount ──▶ GET /api/auth/admin-setup-status                          │
│                  │                                                      │
│                  ├── needsSetup: true  ──▶ [ First-Time Setup Wizard ]  │
│                  │                           • Name, Email, Brand       │
│                  │                           • Password + Confirm + Eye │
│                  │                           • POST /api/auth/admin-setup
│                  │                                  │                   │
│                  └── needsSetup: false ──▶ [ Admin Sign-In Form ]       │
│                                              • Email + Password + Eye   │
│                                              • Inline Error Alert       │
│                                              • POST /api/auth/login     │
│                                                     │                   │
│                                                     ▼                   │
│                                      StoreContext.setAuthSession()      │
│                                      (Updates token, user, localStorage)│
│                                                     │                   │
│                                                     ▼                   │
│                                          [ Admin Studio Workspace ]     │
└─────────────────────────────────────────────────────────────────────────┘
```

- **Data Model & State**:
  - `store_settings`: Add `admin_setup_completed` (`'0'` when unclaimed, `'1'` once claimed via wizard, credential update, or explicit env `ADMIN_EMAIL` + `ADMIN_PASSWORD`).
  - `users`: Primary `role = 'admin'` record updated cleanly during first-time setup (updating email, name, and bcrypt hash, and resolving any pre-existing unclaimed customer row with the same email if present during initial claim).
  - Global Auth Context: Holds `token`, `user`, `login`, `register`, `logout`, plus `setSession(token, user)` to sync post-setup and post-credential-update sessions cleanly.

- **Interactive Component & State Mapping**:
  - **Setup Status Loader**: Fetches `/api/auth/admin-setup-status` before rendering either the Setup Wizard or Sign-In form, preventing flashes of the wrong screen and handling network retries gracefully.
  - **Setup Wizard Form**: Validates email format, password length (`>= 6`), and password confirmation match; toggles field visibility; submits to `POST /api/auth/admin-setup`; marks `needsSetup = false`; updates global auth session; transitions straight into the Admin Studio overview.
  - **Admin Sign-In Form**: Displays inline error alert on `401` / `403` responses (clearing automatically as the user edits inputs), includes password visibility toggle, and checks `user.role === 'admin'`.
  - **In-Dashboard Credential Editor**: Submits to `PUT /api/admin/credentials` (which also marks `admin_setup_completed = '1'`), updates `StoreContext` session immediately via `setSession`, clears sensitive password inputs, and displays confirmation feedback.
