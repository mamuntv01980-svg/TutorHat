# Security Summary

TutorHat has been hardened across client state management, Firestore Security Rules, Admin authentication, and Express API endpoints so that public hosting (Netlify + GitHub) and Firebase Firestore run securely without exposing PII or credentials.

## Key Security Controls Implemented
- **Zero Backdoor Credentials**: Removed all hardcoded fallback admin passwords/PINs (`5078`, `2026`) and client-side dummy OTP display from `adminAuth.ts`, `AdminAuthBarrier.tsx`, `AdminDashboard.tsx`, `server.ts`, and `store.ts`.
- **Firebase Auth Admin Verification & Reset**: Added Google Sign-In (`mamuntv01980@gmail.com` / `admin@tutorhat.com`), Firebase Email/Password sign-in, and real Firebase `sendPasswordResetEmail` password recovery with persistent Android Home Screen PWA Admin session restoration (`onAuthStateChanged`).
- **Timing-Safe Server Auth & Rate Limiting**: Rewrote `/api/admin/verify` to verify salted SHA-256 digests with `crypto.timingSafeEqual`, added 5-attempt / 15-minute IP lockout, issued opaque `x-admin-token` bearer tokens checked by `requireAdminMiddleware`, and restricted CORS origins.
- **Zero-Trust Firestore Security Rules**: Replaced blanket `allow read, write: if true` rules with hardened per-collection ABAC rules across all 21 collections (`admins`, `settings`, `users`, `tutors`, `public_tutors`, `requests`, `jobs`, `applications`, `demos`, `confirmations`, `attendance`, `payments`, `certificates`, `reviews`, `notifications`, `notices`, `messages`, `referrals`, `progress_reports`, `chat_conversations`, `chat_messages`), verified with zero findings via `@firebase/eslint-plugin-security-rules`.
- **PII & Settings Isolation**: Split verified public tutor cards into `public_tutors` (stripping phones, emails, NID/KYC docs) and split platform branding into `settings/public` separate from `settings/adminSecurity`. Unauthenticated users can only read published jobs, published notices, approved reviews, `settings/public`, and `public_tutors`.
- **Repository Hygiene**: Excluded runtime `data/`, `.firebase/`, `.backup_pre_firebase/`, `.env*`, and `DRAFT_firestore.rules` in `.gitignore`, and removed remaining fake ID references (`tut_01`) and browser `alert`/`confirm` popups.

## PoC Verification

- **Firestore Security Rules Linter**: `npx eslint firestore.rules` passes with exit code `0` and 0 errors/warnings against `@firebase/eslint-plugin-security-rules`.
- **Unauthenticated Data Isolation**: Unauthenticated reads against `users`, `tutors`, `requests`, `messages`, `payments`, and `settings/adminSecurity` fail with `PERMISSION_DENIED`, while public reads for `settings/public`, published `jobs`, published `notices`, and verified `public_tutors` succeed.
- **Protected API Rejection**: Unauthenticated `POST /api/reset-demo`, `DELETE /api/jobs/*`, and invalid `POST /api/admin/verify` payloads return HTTP `401 Unauthorized`, and `GET /api/sync` unauthenticated returns only published jobs, sanitized verified tutors, and public settings with zero user hashes or PII.
- **TypeScript & Production Bundle**: `npx tsc --noEmit` and `npm run build` succeed cleanly for deployment on port 3000 (dev) and Netlify static hosting (production).
