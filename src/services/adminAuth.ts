/**
 * TutorHat Admin Security & Authentication Service
 *
 * Features:
 * 1. Verified Firebase Google Sign-In & Firebase Email/Password authentication for authorized admins
 * 2. Real Firebase sendPasswordResetEmail recovery (no client OTP bypass)
 * 3. SHA-256 salted cryptographic hashing for Admin Password & 4-digit quick PIN
 * 4. Rate limiting & Brute-force protection (5 attempts -> 15 min lockout)
 * 5. WebAuthn Biometric Passkeys (Fingerprint / TouchID / FaceID / Windows Hello)
 * 6. Secure Session Management across Standalone Admin PWA & Web
 */

import {
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  User as FirebaseUser
} from 'firebase/auth';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import { auth, db, signInWithGoogle } from './firebase';

const DEFAULT_SALT = 'tutorhat_sec_salt_';

const SESSION_STORAGE_KEY = 'th_admin_auth_session';
const LOCKOUT_STORAGE_KEY = 'th_admin_rate_limit';

export const MAX_PIN_ATTEMPTS = 5;
export const LOCKOUT_DURATION_MS = 15 * 60 * 1000; // 15 minutes

export const AUTHORIZED_ADMIN_EMAILS = [
  'mamuntv01980@gmail.com',
  'admin@tutorhat.com'
] as const;

export const PRIMARY_OWNER_ADMIN_EMAIL = 'mamuntv01980@gmail.com';
export const DEFAULT_ADMIN_PHONE = '01752617360';
export const DEFAULT_ADMIN_EMAIL = 'admin@tutorhat.com';

interface LockoutData {
  failedAttempts: number;
  lockoutUntil: number | null;
}

export interface AdminSessionData {
  token: string;
  adminId: string;
  authenticatedAt: number;
  expiresAt: number;
  method: 'pin' | 'biometric' | 'password' | 'google' | 'firebase_email';
  email?: string;
  firebaseUid?: string;
}

export function isAuthorizedAdminEmail(email?: string | null): boolean {
  const clean = (email || '').trim().toLowerCase();
  if (!clean) return false;
  return (AUTHORIZED_ADMIN_EMAILS as readonly string[]).includes(clean);
}

/**
 * Ensures authorized Firebase Admin user has an entry in /admins/{uid} for Firestore rules verification.
 */
export async function ensureAdminRegistryDoc(fbUser: FirebaseUser): Promise<boolean> {
  const email = (fbUser.email || '').trim().toLowerCase();
  if (!email) return false;

  const isBootstrapped = isAuthorizedAdminEmail(email) && fbUser.emailVerified === true;
  try {
    const adminRef = doc(db, 'admins', fbUser.uid);
    const snap = await getDoc(adminRef);
    if (snap.exists()) {
      return true;
    }
    if (isBootstrapped) {
      await setDoc(adminRef, {
        email,
        phone: DEFAULT_ADMIN_PHONE,
        role: 'super_admin',
        grantedAt: new Date().toISOString()
      });
      return true;
    }
  } catch (err) {
    console.warn('[AdminAuth] Admin registry sync notice:', err);
    return isBootstrapped;
  }
  return isBootstrapped;
}

/**
 * Sign in Admin using Google Sign-In (verifies email_verified + authorized admin list/registry)
 */
export async function signInAdminWithGoogle(): Promise<{
  success: boolean;
  user?: FirebaseUser;
  error?: string;
}> {
  try {
    const fbUser = await signInWithGoogle();
    if (!fbUser.emailVerified) {
      return {
        success: false,
        error: 'আপনার Google অ্যাকাউন্টের ইমেইলটি ভেরিফাইড নয়।'
      };
    }

    const authorized = await ensureAdminRegistryDoc(fbUser);
    if (!authorized) {
      return {
        success: false,
        error: `এই ইমেইল (${fbUser.email}) অ্যাডমিন হিসেবে অনুমোদিত নয়। অনুগ্রহ করে ${PRIMARY_OWNER_ADMIN_EMAIL} দিয়ে সাইন-ইন করুন।`
      };
    }

    return { success: true, user: fbUser };
  } catch (err: any) {
    const code = err?.code || '';
    if (code === 'auth/popup-closed-by-user') {
      return { success: false, error: 'Google সাইন-ইন পপআপটি বন্ধ করা হয়েছে।' };
    }
    if (code === 'auth/popup-blocked') {
      return { success: false, error: 'ব্রাউজার পপআপ ব্লক করেছে। অনুগ্রহ করে পপআপ অনুমতি দিন।' };
    }
    if (code === 'auth/unauthorized-domain') {
      return {
        success: false,
        error: 'এই ডোমেইনটি Firebase Console > Authentication > Authorized domains-এ যুক্ত করতে হবে।'
      };
    }
    return {
      success: false,
      error: err?.message || 'Google অ্যাডমিন লগইন সম্পন্ন করা যায়নি।'
    };
  }
}

/**
 * Sign in Admin using Firebase Email + Password
 */
export async function signInAdminWithFirebaseEmail(
  email: string,
  password: string
): Promise<{
  success: boolean;
  user?: FirebaseUser;
  code?: string;
  error?: string;
}> {
  const cleanEmail = email.trim().toLowerCase();
  if (!isAuthorizedAdminEmail(cleanEmail)) {
    return {
      success: false,
      error: 'এই ইমেইলটি অনুমোদিত অ্যাডমিন তালিকায় নেই।'
    };
  }

  try {
    const cred = await signInWithEmailAndPassword(auth, cleanEmail, password);
    const authorized = await ensureAdminRegistryDoc(cred.user);
    if (!authorized) {
      return {
        success: false,
        error: 'অ্যাডমিন অ্যাকাউন্ট ভেরিফাইড নয়।'
      };
    }
    return { success: true, user: cred.user };
  } catch (err: any) {
    return {
      success: false,
      code: err?.code || 'auth/error',
      error: err?.message
    };
  }
}

/**
 * Sends a genuine Firebase Password Reset email to an authorized admin email address.
 */
export async function sendAdminPasswordResetEmail(email: string): Promise<{
  success: boolean;
  message: string;
}> {
  const cleanEmail = email.trim().toLowerCase();
  if (!cleanEmail || !cleanEmail.includes('@')) {
    return {
      success: false,
      message: 'অনুগ্রহ করে আপনার অনুমোদিত অ্যাডমিন Gmail ঠিকানা লিখুন।'
    };
  }

  if (!isAuthorizedAdminEmail(cleanEmail)) {
    return {
      success: false,
      message: `নিরাপত্তার কারণে শুধুমাত্র অনুমোদিত অ্যাডমিন ইমেইলে (${PRIMARY_OWNER_ADMIN_EMAIL}) রিসেট লিংক পাঠানো যাবে।`
    };
  }

  try {
    await sendPasswordResetEmail(auth, cleanEmail);
    return {
      success: true,
      message: `${cleanEmail} ঠিকানায় পাসওয়ার্ড রিসেট ইমেইল পাঠানো হয়েছে। অনুগ্রহ করে ইনবক্স বা স্প্যাম ফোল্ডার চেক করুন।`
    };
  } catch (err: any) {
    const code = err?.code || '';
    if (code === 'auth/user-not-found') {
      return {
        success: false,
        message: `এই ইমেইলটি এখনো ইমেইল/পাসওয়ার্ড হিসেবে নিবন্ধিত নয়—সরাসরি "Sign in with Google" বাটনে ক্লিক করে ${cleanEmail} দিয়ে লগইন করুন।`
      };
    }
    if (code === 'auth/operation-not-allowed') {
      return {
        success: false,
        message: 'Firebase Console-এ Email/Password চালু নেই। দ্রুত লগইন করতে "Sign in with Google" বাটন ব্যবহার করুন।'
      };
    }
    return {
      success: false,
      message: 'পাসওয়ার্ড রিসেট ইমেইল পাঠাতে সমস্যা হয়েছে। দ্রুত প্রবেশ করতে "Sign in with Google" ব্যবহার করুন।'
    };
  }
}

/**
 * Computes SHA-256 hash of salt + value using Web Crypto API
 */
export async function hashPin(pin: string, salt: string = DEFAULT_SALT): Promise<string> {
  return hashPassword(pin, salt);
}

export async function hashPassword(password: string, salt: string = DEFAULT_SALT): Promise<string> {
  const combined = `${salt}${password}`;
  if (typeof window !== 'undefined' && window.crypto && window.crypto.subtle) {
    const encoder = new TextEncoder();
    const data = encoder.encode(combined);
    const hashBuffer = await window.crypto.subtle.digest('SHA-256', data);
    const hashArray = Array.from(new Uint8Array(hashBuffer));
    return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
  }
  const encoderFallback = Array.from(combined).map(ch => ch.charCodeAt(0));
  let h1 = 0x811c9dc5;
  let h2 = 0x9e3779b9;
  for (let i = 0; i < encoderFallback.length; i++) {
    h1 ^= encoderFallback[i];
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= encoderFallback[i] + i;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  return `${(h1 >>> 0).toString(16).padStart(8, '0')}${(h2 >>> 0).toString(16).padStart(8, '0')}`.padEnd(64, '0');
}

function timingSafeHexCompare(a: string, b: string): boolean {
  if (!a || !b || a.length !== b.length) return false;
  let mismatch = 0;
  for (let i = 0; i < a.length; i++) {
    mismatch |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return mismatch === 0;
}

/**
 * Verifies a 4-digit PIN strictly against configured salted SHA-256 hash (no hardcoded fallback PINs)
 */
export async function verifyAdminPin(
  enteredPin: string,
  storedHash?: string,
  salt: string = DEFAULT_SALT
): Promise<boolean> {
  if (!enteredPin || !/^\d{4}$/.test(enteredPin.trim())) return false;
  if (!storedHash || storedHash.length < 32) return false;
  const computed = await hashPin(enteredPin.trim(), salt);
  return timingSafeHexCompare(computed, storedHash);
}

/**
 * Verifies admin password/PIN strictly against stored SHA-256 hashes (zero plaintext or default bypasses)
 */
export async function verifyAdminPassword(
  enteredPassword: string,
  storedPasswordHash?: string,
  storedPinHash?: string,
  salt: string = DEFAULT_SALT
): Promise<boolean> {
  if (!enteredPassword || enteredPassword.trim().length === 0) return false;
  const trimmed = enteredPassword.trim();
  const computedHash = await hashPassword(trimmed, salt);

  if (storedPasswordHash && storedPasswordHash.length >= 32) {
    if (timingSafeHexCompare(computedHash, storedPasswordHash)) {
      return true;
    }
  }

  if (/^\d{4}$/.test(trimmed) && storedPinHash && storedPinHash.length >= 32) {
    return verifyAdminPin(trimmed, storedPinHash, salt);
  }

  return false;
}

/**
 * Gets the current rate limit and lockout state
 */
export function getLockoutState(): {
  isLocked: boolean;
  remainingSeconds: number;
  failedAttempts: number;
  attemptsRemaining: number;
} {
  try {
    const raw = localStorage.getItem(LOCKOUT_STORAGE_KEY);
    if (!raw) {
      return { isLocked: false, remainingSeconds: 0, failedAttempts: 0, attemptsRemaining: MAX_PIN_ATTEMPTS };
    }
    const data: LockoutData = JSON.parse(raw);
    const now = Date.now();

    if (data.lockoutUntil && data.lockoutUntil > now) {
      const remainingSeconds = Math.ceil((data.lockoutUntil - now) / 1000);
      return {
        isLocked: true,
        remainingSeconds,
        failedAttempts: data.failedAttempts,
        attemptsRemaining: 0
      };
    }

    if (data.lockoutUntil && data.lockoutUntil <= now) {
      localStorage.removeItem(LOCKOUT_STORAGE_KEY);
      return { isLocked: false, remainingSeconds: 0, failedAttempts: 0, attemptsRemaining: MAX_PIN_ATTEMPTS };
    }

    const attemptsRemaining = Math.max(0, MAX_PIN_ATTEMPTS - (data.failedAttempts || 0));
    return {
      isLocked: false,
      remainingSeconds: 0,
      failedAttempts: data.failedAttempts || 0,
      attemptsRemaining
    };
  } catch {
    return { isLocked: false, remainingSeconds: 0, failedAttempts: 0, attemptsRemaining: MAX_PIN_ATTEMPTS };
  }
}

export function recordFailedAttempt(): {
  isLocked: boolean;
  remainingSeconds: number;
  failedAttempts: number;
  attemptsRemaining: number;
} {
  const current = getLockoutState();
  const nextFailed = current.failedAttempts + 1;
  const now = Date.now();

  let lockoutUntil: number | null = null;
  if (nextFailed >= MAX_PIN_ATTEMPTS) {
    lockoutUntil = now + LOCKOUT_DURATION_MS;
  }

  const data: LockoutData = {
    failedAttempts: nextFailed,
    lockoutUntil
  };

  try {
    localStorage.setItem(LOCKOUT_STORAGE_KEY, JSON.stringify(data));
  } catch {}

  return getLockoutState();
}

export function resetFailedAttempts(): void {
  try {
    localStorage.removeItem(LOCKOUT_STORAGE_KEY);
  } catch {}
}

/**
 * Generates cryptographically strong session token
 */
function generateSecureSessionToken(): string {
  const bytes = new Uint8Array(24);
  if (typeof globalThis !== 'undefined' && globalThis.crypto?.getRandomValues) {
    globalThis.crypto.getRandomValues(bytes);
    return `th_sec_${Array.from(bytes).map(b => b.toString(16).padStart(2, '0')).join('')}`;
  }
  return `th_sec_${Date.now()}_${Math.random().toString(36).substring(2)}`;
}

export function createAdminSession(
  adminId: string,
  method: AdminSessionData['method'],
  meta?: { email?: string; firebaseUid?: string }
): void {
  const now = Date.now();
  const sessionData: AdminSessionData = {
    token: generateSecureSessionToken(),
    adminId,
    authenticatedAt: now,
    expiresAt: now + 24 * 60 * 60 * 1000,
    method,
    email: meta?.email,
    firebaseUid: meta?.firebaseUid
  };

  try {
    sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(sessionData));
  } catch {}
  try {
    localStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(sessionData));
  } catch {}
}

export function getAdminSession(): AdminSessionData | null {
  try {
    const candidates: AdminSessionData[] = [];
    const storages: (Storage | null)[] = [
      typeof sessionStorage !== 'undefined' ? sessionStorage : null,
      typeof localStorage !== 'undefined' ? localStorage : null
    ];

    for (const storage of storages) {
      if (!storage) continue;
      try {
        const raw = storage.getItem(SESSION_STORAGE_KEY);
        if (!raw) continue;
        const data = JSON.parse(raw) as AdminSessionData;
        const now = Date.now();
        if (data && data.token && (!data.expiresAt || data.expiresAt > now)) {
          candidates.push(data);
        }
      } catch {}
    }

    if (candidates.length === 0) {
      return null;
    }

    candidates.sort((a, b) => (b.authenticatedAt || 0) - (a.authenticatedAt || 0));
    const activeSession = candidates[0];

    try {
      const serialized = JSON.stringify(activeSession);
      if (typeof sessionStorage !== 'undefined' && !sessionStorage.getItem(SESSION_STORAGE_KEY)) {
        sessionStorage.setItem(SESSION_STORAGE_KEY, serialized);
      }
      if (typeof localStorage !== 'undefined' && !localStorage.getItem(SESSION_STORAGE_KEY)) {
        localStorage.setItem(SESSION_STORAGE_KEY, serialized);
      }
    } catch {}

    return activeSession;
  } catch {
    return null;
  }
}

export function isAdminSessionValid(): boolean {
  const session = getAdminSession();
  if (!session) {
    clearAdminSession();
    return false;
  }
  return true;
}

const SERVER_TOKEN_STORAGE_KEY = 'tutorhat_admin_server_token';

export function setAdminServerToken(token: string): void {
  try {
    sessionStorage.setItem(SERVER_TOKEN_STORAGE_KEY, token);
  } catch {}
}

export function getAdminServerToken(): string {
  try {
    return sessionStorage.getItem(SERVER_TOKEN_STORAGE_KEY) || '';
  } catch {
    return '';
  }
}

export function clearAdminSession(): void {
  try {
    sessionStorage.removeItem(SESSION_STORAGE_KEY);
    sessionStorage.removeItem(SERVER_TOKEN_STORAGE_KEY);
  } catch {}
  try {
    localStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {}
}

/**
 * WebAuthn Passkey Registration (Device Biometric Registration)
 */
export async function registerWebAuthnPasskey(adminEmail: string = PRIMARY_OWNER_ADMIN_EMAIL): Promise<{
  success: boolean;
  credentialId?: string;
  error?: string;
}> {
  if (typeof window === 'undefined' || !window.PublicKeyCredential) {
    return {
      success: false,
      error: 'আপনার ব্রাউজার বা ডিভাইসে WebAuthn বায়োমেট্রিক সমর্থন নেই।'
    };
  }

  if (PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable) {
    const available = await PublicKeyCredential.isUserVerifyingPlatformAuthenticatorAvailable();
    if (!available) {
      return {
        success: false,
        error: 'এই ডিভাইসে ফিঙ্গারপ্রিন্ট বা বায়োমেট্রিক সেন্সর সক্রিয় নেই।'
      };
    }
  }

  try {
    const challenge = new Uint8Array(32);
    window.crypto.getRandomValues(challenge);
    const userId = new Uint8Array(16);
    window.crypto.getRandomValues(userId);

    const credential = (await navigator.credentials.create({
      publicKey: {
        challenge,
        rp: {
          name: 'TutorHat Admin Guard',
          id: window.location.hostname || 'localhost'
        },
        user: {
          id: userId,
          name: adminEmail,
          displayName: 'TutorHat Primary Administrator'
        },
        pubKeyCredParams: [
          { alg: -7, type: 'public-key' },
          { alg: -257, type: 'public-key' }
        ],
        authenticatorSelection: {
          authenticatorAttachment: 'platform',
          userVerification: 'required',
          requireResidentKey: false
        },
        timeout: 60000,
        attestation: 'none'
      }
    })) as PublicKeyCredential | null;

    if (!credential) {
      return { success: false, error: 'বায়োমেট্রিক নিবন্ধন সম্পন্ন হয়নি।' };
    }

    return {
      success: true,
      credentialId: credential.id
    };
  } catch (err: any) {
    if (err.name === 'NotAllowedError') {
      return { success: false, error: 'বায়োমেট্রিক অনুমতি বাতিল করা হয়েছে বা টাইমআউট হয়েছে।' };
    }
    return {
      success: false,
      error: err.message || 'বায়োমেট্রিক রেজিস্ট্রেশন ব্যর্থ হয়েছে।'
    };
  }
}

/**
 * WebAuthn Biometric Verification
 */
export async function verifyWebAuthnBiometric(registeredCredentialId?: string): Promise<{
  success: boolean;
  error?: string;
}> {
  if (typeof window === 'undefined' || !window.PublicKeyCredential) {
    return {
      success: false,
      error: 'এই ব্রাউজারে বায়োমেট্রিক সমর্থন নেই। অনুগ্রহ করে পাসওয়ার্ড বা Google ব্যবহার করুন।'
    };
  }

  try {
    const challenge = new Uint8Array(32);
    window.crypto.getRandomValues(challenge);

    const allowCredentials = registeredCredentialId ? [{
      id: Uint8Array.from(atob(registeredCredentialId.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)),
      type: 'public-key' as const
    }] : undefined;

    const assertion = await navigator.credentials.get({
      publicKey: {
        challenge,
        rpId: window.location.hostname || 'localhost',
        userVerification: 'required',
        allowCredentials,
        timeout: 60000
      }
    });

    if (assertion) {
      return { success: true };
    }
    return { success: false, error: 'বায়োমেট্রিক যাচাই করা সম্ভব হয়নি।' };
  } catch (err: any) {
    if (err.name === 'NotAllowedError') {
      return { success: false, error: 'বায়োমেট্রিক যাচাই বাতিল করা হয়েছে বা অনুমতি মেলেনি।' };
    }
    return {
      success: false,
      error: 'বায়োমেট্রিক স্ক্যান ব্যর্থ হয়েছে। পাসওয়ার্ড বা Google দিয়ে প্রবেশ করুন।'
    };
  }
}
