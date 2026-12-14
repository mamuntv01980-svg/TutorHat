# TutorHat Security Specification & Payload-First Verification

## 1. Data & Access Invariants
1. **Master Deny Default**: Every Firestore path is denied unless explicitly matched and satisfied.
2. **PII Isolation**:
   - Unauthenticated users can ONLY read: `settings/public` (where `appName == 'TutorHat'`), `public_tutors` (`verificationStatus == 'verified'`, zero phone/email/NID/KYC fields), `jobs` (`status == 'published'`), `notices` (`status == 'published'`), and `reviews` (`status == 'approved'`).
   - Private collections (`users`, `tutors`, `requests`, `applications`, `demos`, `confirmations`, `attendance`, `payments`, `certificates`, `notifications`, `messages`, `referrals`, `progress_reports`, `chat_conversations`, `chat_messages`, `settings/adminSecurity`) are strictly locked to verified Admins (`isAdmin()`) or resource owners/participants (`request.auth.uid == resource.data.firebaseUid` / `request.auth.uid in resource.data.participantUids`).
3. **Zero Privilege Self-Escalation**:
   - Normal signups (`users` create) are restricted to `role in ['guardian', 'tutor']` and `status == 'active'`; non-admins can never assign `role: 'admin'` or modify `role`, `status`, or `adminRoleLevel`.
   - Tutors can never set `verificationStatus: 'verified'`, `trustScore`, `badgeLevel`, `isNidVerified`, `isStudentIdVerified`, or `isAcademicVerified`.
   - `isBootstrappedAdmin()` and `isAdmin()` strictly enforce `request.auth.token.email_verified == true`.
4. **Immutable Ownership & Terminal Locks**:
   - `firebaseUid`, `guardianFirebaseUid`, `tutorFirebaseUid`, `participantIds`, and `referrerFirebaseUid` cannot be reassigned after creation by non-admins.
   - Confirmed terminal states (`confirmations` in `completed`/`cancelled`, `jobs` in `appointed`/`closed`) block non-admin mutations.
5. **Path & Field Size Enforcements**:
   - Document IDs must match `^[a-zA-Z0-9_\-]+$` (<= 128 chars).
   - Every string and list payload is type- and length-checked via `isValid*()` helpers on both `create` and `update`.

## 2. Adversarial Test Matrix ("Dirty Dozen" Payloads)
1. **Unauthenticated PII Read (`users` list/get)**: Unauthenticated client attempts `getDocs(collection(db, 'users'))` -> MUST fail (`PERMISSION_DENIED`).
2. **Unauthenticated Security Config Read (`settings/adminSecurity`)**: Unauthenticated client attempts `getDoc(doc(db, 'settings', 'adminSecurity'))` -> MUST fail (`PERMISSION_DENIED`).
3. **Email Spoofing Admin Bypass**: Authenticated user has `email: 'mamuntv01980@gmail.com'` with `email_verified: false` -> MUST fail `isAdmin()` (`PERMISSION_DENIED`).
4. **Privilege Escalation on Signup (`users` create)**: User attempts to create `users/usr_evil` with `{ id: 'usr_evil', role: 'admin', status: 'active', firebaseUid: uid }` -> MUST fail (`PERMISSION_DENIED`).
5. **Role Elevation on Update (`users` update)**: Existing tutor updates `role: 'admin'` on their own user doc -> MUST fail (`PERMISSION_DENIED`).
6. **Self-Verification on Tutor Profile (`tutors` create/update)**: Tutor sets `{ verificationStatus: 'verified', isNidVerified: true }` -> MUST fail (`PERMISSION_DENIED`).
7. **PII Injection into Public Directory (`public_tutors` create)**: Non-admin writes `{ verificationStatus: 'verified', phone: '01700000000' }` -> MUST fail (`PERMISSION_DENIED`).
8. **Shadow / Ghost Key Write (`requests` update)**: Authenticated guardian adds arbitrary ghost field `{ adminApprovedOverride: true }` -> MUST fail (`PERMISSION_DENIED`).
9. **Cross-User Application Tamper (`applications` update)**: Uninvolved third user changes `status: 'selected'` on another tutor's application -> MUST fail (`PERMISSION_DENIED`).
10. **Job Manipulation by Tutor (`jobs` update)**: Signed-in tutor attempts to modify `salary` or `status` instead of incrementing `totalApplications` by 1 -> MUST fail (`PERMISSION_DENIED`).
11. **Chat Snooping (`chat_messages` get/create)**: Authenticated user not in `participantUids` attempts to read or inject a message into another conversation -> MUST fail (`PERMISSION_DENIED`).
12. **Resource / ID Poisoning (`tutors` / `requests` create)**: Attacker passes oversized 500-char doc ID (`a`.repeat(500)) or string > max size -> MUST fail (`PERMISSION_DENIED`).
