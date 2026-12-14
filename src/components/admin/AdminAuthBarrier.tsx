import React, { useState, useEffect } from 'react';
import {
  ShieldAlert,
  Fingerprint,
  AlertTriangle,
  CheckCircle2,
  Clock,
  X,
  LogIn,
  Mail,
  Lock,
  Eye,
  EyeOff,
  ArrowLeft,
  ShieldCheck,
  KeyRound
} from 'lucide-react';
import { useApp } from '../../context/AppContext';
import { store } from '../../services/store';
import {
  verifyAdminPassword,
  getLockoutState,
  recordFailedAttempt,
  resetFailedAttempts,
  createAdminSession,
  verifyWebAuthnBiometric,
  signInAdminWithGoogle,
  signInAdminWithFirebaseEmail,
  sendAdminPasswordResetEmail,
  isAuthorizedAdminEmail,
  setAdminServerToken,
  PRIMARY_OWNER_ADMIN_EMAIL,
  DEFAULT_ADMIN_PHONE
} from '../../services/adminAuth';

interface AdminAuthBarrierProps {
  onSuccess?: (adminId?: string) => void;
  onCancel?: () => void;
  isModal?: boolean;
}

export const AdminAuthBarrier: React.FC<AdminAuthBarrierProps> = ({
  onSuccess,
  onCancel,
  isModal = false
}) => {
  const { loginAs, settings, navigateTo } = useApp();

  // Mode: 'login' | 'forgot_password'
  const [authView, setAuthView] = useState<'login' | 'forgot_password'>('login');

  const registeredPhone = settings.adminSecurity?.primaryAdminPhone || DEFAULT_ADMIN_PHONE;
  const registeredEmail = settings.adminSecurity?.primaryAdminEmail || PRIMARY_OWNER_ADMIN_EMAIL;

  const [identifier, setIdentifier] = useState<string>(PRIMARY_OWNER_ADMIN_EMAIL);
  const [password, setPassword] = useState<string>('');
  const [showPassword, setShowPassword] = useState<boolean>(false);
  const [loginError, setLoginError] = useState<string>('');
  const [isVerifying, setIsVerifying] = useState<boolean>(false);
  const [isGoogleLoading, setIsGoogleLoading] = useState<boolean>(false);
  const [authSuccess, setAuthSuccess] = useState<boolean>(false);
  const [successMessage, setSuccessMessage] = useState<string>('');

  const [lockout, setLockout] = useState(getLockoutState());
  const hasBiometric = Boolean(settings.adminSecurity?.biometricPasskeyRegistered);

  // Forgot password state (Real Firebase Password Reset Email)
  const [resetEmail, setResetEmail] = useState<string>(PRIMARY_OWNER_ADMIN_EMAIL);
  const [resetError, setResetError] = useState<string>('');
  const [resetSuccessMsg, setResetSuccessMsg] = useState<string>('');
  const [isSendingReset, setIsSendingReset] = useState<boolean>(false);

  useEffect(() => {
    let interval: NodeJS.Timeout | null = null;
    if (lockout.isLocked) {
      interval = setInterval(() => {
        setLockout(getLockoutState());
      }, 1000);
    }
    return () => {
      if (interval) clearInterval(interval);
    };
  }, [lockout.isLocked]);

  const formatCountdown = (seconds: number) => {
    const mins = Math.floor(seconds / 60);
    const secs = seconds % 60;
    return `${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
  };

  const completeAdminAuth = (
    method: 'google' | 'firebase_email' | 'password' | 'pin' | 'biometric',
    message: string,
    meta?: { email?: string; firebaseUid?: string }
  ) => {
    resetFailedAttempts();
    setLockout(getLockoutState());
    const existingAdmin = store.getState().users.find(u => u.role === 'admin');
    const adminId = existingAdmin ? existingAdmin.id : 'user_admin_01';

    createAdminSession(adminId, method, meta);
    setAuthSuccess(true);
    setSuccessMessage(message);

    loginAs('admin', adminId);
    if (onSuccess) {
      setTimeout(() => {
        onSuccess(adminId);
      }, 150);
    }
  };

  // --- 1. GOOGLE SIGN-IN FOR AUTHORIZED ADMIN ---
  const handleGoogleAdminLogin = async () => {
    if (isGoogleLoading || isVerifying) return;
    setLoginError('');
    setResetError('');
    setIsGoogleLoading(true);

    try {
      const result = await signInAdminWithGoogle();
      if (!result.success || !result.user) {
        setLoginError(result.error || 'Google অ্যাডমিন লগইন সফল হয়নি।');
        return;
      }

      completeAdminAuth(
        'google',
        `স্বাগতম! ${result.user.email} দিয়ে অ্যাডমিন যাচাই সম্পন্ন হয়েছে। ড্যাশবোর্ড খোলা হচ্ছে...`,
        {
          email: result.user.email || undefined,
          firebaseUid: result.user.uid
        }
      );
    } catch (err: any) {
      setLoginError(err?.message || 'Google লগইন সম্পন্ন করা যায়নি।');
    } finally {
      setIsGoogleLoading(false);
    }
  };

  // --- 2. SECURE EMAIL/PHONE + PASSWORD/PIN LOGIN ---
  const handlePasswordLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const enteredValue = password.trim();
    const trimmedIdentifier = identifier.trim();

    if (isVerifying || isGoogleLoading) return;
    setLoginError('');

    if (!trimmedIdentifier) {
      setLoginError('অনুগ্রহ করে আপনার অনুমোদিত অ্যাডমিন Gmail অথবা মোবাইল নম্বর লিখুন।');
      return;
    }

    if (!enteredValue) {
      setLoginError('অনুগ্রহ করে আপনার অ্যাডমিন পাসওয়ার্ড অথবা ৪-ডিজিটের PIN লিখুন।');
      return;
    }

    if (lockout.isLocked) return;

    setIsVerifying(true);

    try {
      const normalizedInput = trimmedIdentifier.toLowerCase();

      // A. Try real Firebase Email/Password authentication when authorized admin email is entered
      if (isAuthorizedAdminEmail(normalizedInput)) {
        const fbRes = await signInAdminWithFirebaseEmail(normalizedInput, enteredValue);
        if (fbRes.success && fbRes.user) {
          completeAdminAuth(
            'firebase_email',
            'Firebase অ্যাডমিন যাচাই সফল হয়েছে! ড্যাশবোর্ডে প্রবেশ করানো হচ্ছে...',
            { email: fbRes.user.email || undefined, firebaseUid: fbRes.user.uid }
          );
          return;
        }
      }

      // B. Try backend Express verification if running in full-stack Node environment
      let serverVerified = false;
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 1500);
        const res = await fetch('/api/admin/verify', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            identifier: trimmedIdentifier,
            password: enteredValue,
            pin: /^\d{4}$/.test(enteredValue) ? enteredValue : undefined
          }),
          signal: controller.signal
        });
        clearTimeout(timeoutId);

        if (res.ok) {
          const contentType = res.headers.get('content-type') || '';
          if (contentType.includes('application/json')) {
            const json = await res.json();
            if (json.success) {
              serverVerified = true;
              if (typeof json.token === 'string' && json.token) {
                setAdminServerToken(json.token);
              }
            }
          }
        }
      } catch {
        // Static Netlify environment does not expose /api/*
      }

      // C. Validate against synced salted SHA-256 hashes (zero plaintext fallback)
      const storedPasswordHash = settings.adminSecurity?.adminPasswordHash;
      const storedPinHash = settings.adminSecurity?.adminPinHash;
      const salt = settings.adminSecurity?.adminPinSalt || 'tutorhat_sec_salt_';

      const isPasswordValid =
        serverVerified ||
        (await verifyAdminPassword(enteredValue, storedPasswordHash, storedPinHash, salt));

      const normalizedPhone = registeredPhone.toLowerCase();
      const normalizedEmail = registeredEmail.toLowerCase();
      const isIdentifierValid =
        serverVerified ||
        normalizedInput === normalizedPhone ||
        normalizedInput === normalizedEmail ||
        isAuthorizedAdminEmail(normalizedInput);

      if (serverVerified || (isPasswordValid && isIdentifierValid)) {
        completeAdminAuth(
          /^\d{4}$/.test(enteredValue) ? 'pin' : 'password',
          'অ্যাডমিন যাচাই সফল হয়েছে! ড্যাশবোর্ডে প্রবেশ করানো হচ্ছে...'
        );
      } else {
        const updatedLockout = recordFailedAttempt();
        setLockout(updatedLockout);

        if (updatedLockout.isLocked) {
          setLoginError(
            'পরপর ৫ বার ভুল করার কারণে অ্যাডমিন অ্যাক্সেস ১৫ মিনিটের জন্য সাময়িক লকআউট করা হয়েছে। পাসওয়ার্ড ভুলে গেলে Google দিয়ে লগইন করুন।'
          );
        } else {
          setLoginError(
            `সঠিক অ্যাডমিন পাসওয়ার্ড/PIN মেলেনি! আর ${updatedLockout.attemptsRemaining} বার চেষ্টা করতে পারবেন — অথবা নিচে "Sign in with Google" ব্যবহার করুন।`
          );
        }
      }
    } catch {
      setLoginError('লগইন যাচাইয়ে ত্রুটি হয়েছে। পুনরায় চেষ্টা করুন।');
    } finally {
      setIsVerifying(false);
    }
  };

  // --- 3. HANDLE BIOMETRIC LOGIN ---
  const handleBiometricAuth = async () => {
    if (isVerifying || lockout.isLocked) return;

    setIsVerifying(true);
    setLoginError('');

    try {
      const credId = settings.adminSecurity?.biometricCredentialId;
      const result = await verifyWebAuthnBiometric(credId);

      if (result.success) {
        completeAdminAuth('biometric', 'বায়োমেট্রিক যাচাই সফল! ড্যাশবোর্ডে প্রবেশ করানো হচ্ছে...');
      } else {
        setLoginError(result.error || 'বায়োমেট্রিক স্ক্যান ব্যর্থ হয়েছে। Google বা পাসওয়ার্ড ব্যবহার করুন।');
      }
    } catch {
      setLoginError('বায়োমেট্রিক অথেন্টিকেশন সম্পন্ন করা যায়নি।');
    } finally {
      setIsVerifying(false);
    }
  };

  // --- 4. REAL FIREBASE PASSWORD RESET EMAIL ---
  const handleSendResetEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    setResetError('');
    setResetSuccessMsg('');
    setIsSendingReset(true);

    try {
      const result = await sendAdminPasswordResetEmail(resetEmail);
      if (result.success) {
        setResetSuccessMsg(result.message);
      } else {
        setResetError(result.message);
      }
    } catch {
      setResetError('পাসওয়ার্ড রিসেট ইমেইল পাঠাতে সমস্যা হয়েছে।');
    } finally {
      setIsSendingReset(false);
    }
  };

  return (
    <div
      className={`w-full max-w-md mx-auto ${
        isModal ? 'p-0' : 'px-4 py-8 sm:py-16'
      }`}
    >
      <div className="bg-white rounded-3xl border border-slate-200/90 shadow-2xl overflow-hidden">
        {/* Header Banner */}
        <div className="bg-gradient-to-r from-blue-950 via-slate-900 to-indigo-950 px-6 py-5 text-white relative">
          {isModal && onCancel && (
            <button
              type="button"
              onClick={onCancel}
              className="absolute top-4 right-4 p-1.5 text-slate-400 hover:text-white rounded-full hover:bg-white/10 transition cursor-pointer"
              title="Close"
            >
              <X className="w-4 h-4" />
            </button>
          )}

          <div className="flex items-center gap-3">
            <div className="w-12 h-12 rounded-2xl bg-gradient-to-tr from-amber-500 to-amber-300 text-blue-950 flex items-center justify-center font-black text-xl shadow-lg ring-4 ring-amber-400/20">
              <ShieldAlert className="w-6 h-6 text-blue-950" />
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h3 className="font-bold text-base sm:text-lg text-white tracking-wide">
                  TutorHat Admin Access
                </h3>
                <span className="text-[10px] bg-amber-400/20 text-amber-300 font-mono font-bold px-2 py-0.5 rounded-full border border-amber-400/30">
                  Verified Auth
                </span>
              </div>
              <p className="text-xs text-slate-300 mt-0.5">
                {authView === 'login'
                  ? 'নিরাপদ অ্যাডমিন পোর্টাল লগইন'
                  : 'ইমেইল রিসেট ও Google রিকভারি'}
              </p>
            </div>
          </div>
        </div>

        {/* Success Indicator */}
        {authSuccess && (
          <div className="p-6">
            <div className="p-4 rounded-2xl bg-emerald-50 border border-emerald-300 text-emerald-900 flex items-center gap-3 shadow-xs">
              <CheckCircle2 className="w-7 h-7 text-emerald-600 shrink-0" />
              <div>
                <p className="font-bold text-sm">লগইন সফল হয়েছে!</p>
                <p className="text-xs text-emerald-700 mt-0.5">{successMessage}</p>
              </div>
            </div>
          </div>
        )}

        {/* VIEW 1: LOGIN */}
        {!authSuccess && authView === 'login' && (
          <div className="p-6 sm:p-7 space-y-4">
            {lockout.isLocked && (
              <div className="p-4 rounded-2xl bg-rose-50 border border-rose-300 text-rose-900 space-y-2">
                <div className="flex items-center gap-2 font-bold text-xs">
                  <Clock className="w-4 h-4 text-rose-600 shrink-0" />
                  <span>সাময়িক নিরাপত্তা লকআউট সক্রিয়!</span>
                </div>
                <p className="text-[11px] text-rose-700 leading-relaxed">
                  পরপর ৫ বার ভুল পাসওয়ার্ড দেয়ার কারণে স্থানীয় পাসওয়ার্ড প্রচেষ্টা ব্লক করা হয়েছে। নিচের Google সাইন-ইন ব্যবহার করুন অথবা অপেক্ষা করুন:
                </p>
                <div className="text-center py-2 bg-rose-100/80 rounded-xl">
                  <span className="font-mono text-xl font-black text-rose-700">
                    {formatCountdown(lockout.remainingSeconds)}
                  </span>
                </div>
              </div>
            )}

            {loginError && (
              <div className="p-3.5 rounded-2xl bg-rose-50 border border-rose-300 text-rose-900 text-xs font-medium flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span className="leading-snug">{loginError}</span>
              </div>
            )}

            {/* Primary Google Sign-In for Admin (Works across Mobile, Desktop, Netlify & PWA) */}
            <div className="space-y-2">
              <button
                type="button"
                disabled={isGoogleLoading || isVerifying}
                onClick={handleGoogleAdminLogin}
                className="w-full py-3.5 px-4 bg-white hover:bg-slate-50 border-2 border-blue-900/20 hover:border-blue-900/40 text-blue-950 font-bold text-xs sm:text-sm rounded-xl shadow-xs transition-all flex items-center justify-center gap-2.5 cursor-pointer disabled:opacity-50"
              >
                <ShieldCheck className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>
                  {isGoogleLoading
                    ? 'Google অ্যাকাউন্ট যাচাই হচ্ছে...'
                    : `Sign in with Google (${PRIMARY_OWNER_ADMIN_EMAIL})`}
                </span>
              </button>
              <p className="text-[11px] text-slate-500 text-center">
                পাসওয়ার্ড ভুলে গেলে বা নতুন ডিভাইসে দ্রুত নিরাপদ প্রবেশের জন্য উপরের Google বাটন ব্যবহার করুন।
              </p>
            </div>

            {hasBiometric && (
              <button
                type="button"
                disabled={isVerifying || lockout.isLocked}
                onClick={handleBiometricAuth}
                className="w-full py-3 px-4 bg-emerald-50 hover:bg-emerald-100 border border-emerald-300 text-emerald-900 font-bold text-xs rounded-xl flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <Fingerprint className="w-4 h-4 text-emerald-700" />
                <span>ফিঙ্গারপ্রিন্ট / বায়োমেট্রিক দিয়ে লগইন করুন</span>
              </button>
            )}

            <div className="relative flex items-center py-1">
              <div className="flex-grow border-t border-slate-200" />
              <span className="shrink mx-3 text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                অথবা পাসওয়ার্ড / PIN দিয়ে লগইন
              </span>
              <div className="flex-grow border-t border-slate-200" />
            </div>

            <form onSubmit={handlePasswordLogin} className="space-y-3.5 text-xs">
              <div>
                <label className="font-bold text-slate-800 block mb-1">
                  অ্যাডমিন Gmail অথবা মোবাইল নম্বর
                </label>
                <div className="relative">
                  <Mail className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5 pointer-events-none" />
                  <input
                    type="text"
                    required
                    value={identifier}
                    onChange={e => setIdentifier(e.target.value)}
                    placeholder={PRIMARY_OWNER_ADMIN_EMAIL}
                    className="w-full pl-10 pr-3.5 py-3 bg-slate-50 border border-slate-300 rounded-xl text-xs font-medium text-slate-900 focus:bg-white focus:border-blue-900 focus:ring-2 focus:ring-blue-900/10 focus:outline-none transition-all"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="font-bold text-slate-800">
                    অ্যাডমিন পাসওয়ার্ড বা ৪-ডিজিট PIN
                  </label>
                  <span className="text-[10px] text-slate-400">
                    অবশিষ্ট চেষ্টা: <strong className="text-slate-700">{lockout.attemptsRemaining}</strong>
                  </span>
                </div>

                <div className="relative">
                  <Lock className="w-4 h-4 text-slate-400 absolute left-3.5 top-3.5 pointer-events-none" />
                  <input
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={e => setPassword(e.target.value)}
                    placeholder="আপনার অ্যাডমিন পাসওয়ার্ড বা PIN লিখুন"
                    className="w-full pl-10 pr-10 py-3 bg-slate-50 border border-slate-300 rounded-xl text-xs font-medium text-slate-900 focus:bg-white focus:border-blue-900 focus:ring-2 focus:ring-blue-900/10 focus:outline-none transition-all"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword(!showPassword)}
                    className="absolute right-3 top-3 text-slate-400 hover:text-slate-700 cursor-pointer p-0.5"
                    title={showPassword ? 'পাসওয়ার্ড লুকান' : 'পাসওয়ার্ড দেখুন'}
                  >
                    {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={isVerifying || lockout.isLocked}
                className="w-full py-3.5 bg-gradient-to-r from-blue-900 via-blue-950 to-indigo-950 hover:from-blue-950 hover:to-slate-900 text-white font-black text-sm rounded-xl shadow-md hover:shadow-lg transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <LogIn className="w-4 h-4 text-amber-400" />
                <span>{isVerifying ? 'যাচাই করা হচ্ছে...' : 'লগইন করুন'}</span>
              </button>

              <div className="text-center pt-1">
                <button
                  type="button"
                  onClick={() => {
                    setAuthView('forgot_password');
                    setResetError('');
                    setResetSuccessMsg('');
                    setLoginError('');
                  }}
                  className="text-xs font-bold text-blue-900 hover:text-blue-700 hover:underline cursor-pointer transition-colors"
                >
                  পাসওয়ার্ড ভুলে গেছেন? (Forgot Password / Reset)
                </button>
              </div>

              {!isModal && (
                <div className="pt-3 border-t border-slate-100 flex items-center justify-center">
                  <button
                    type="button"
                    onClick={() => navigateTo('home')}
                    className="text-xs text-slate-500 hover:text-blue-900 font-medium flex items-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    <span>মূল ওয়েবসাইটে ফিরে যান</span>
                  </button>
                </div>
              )}
            </form>
          </div>
        )}

        {/* VIEW 2: REAL FIREBASE FORGOT PASSWORD & GOOGLE RECOVERY */}
        {!authSuccess && authView === 'forgot_password' && (
          <div className="p-6 sm:p-7 space-y-4">
            <button
              type="button"
              onClick={() => {
                setAuthView('login');
                setResetError('');
                setResetSuccessMsg('');
              }}
              className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-blue-950 cursor-pointer mb-1 transition-colors"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              <span>লগইন পেজে ফিরে যান</span>
            </button>

            <div className="bg-blue-50 border border-blue-200 rounded-2xl p-4 space-y-2 text-xs text-blue-950">
              <div className="flex items-center gap-2 font-bold text-blue-900">
                <KeyRound className="w-4 h-4 text-blue-700 shrink-0" />
                <span>নিরাপদ অ্যাডমিন পাসওয়ার্ড রিকভারি:</span>
              </div>
              <p className="text-[11px] text-blue-900/90 leading-relaxed">
                ১. সরাসরি আপনার অনুমোদিত <strong>{PRIMARY_OWNER_ADMIN_EMAIL}</strong> দিয়ে Google সাইন-ইন করলে পুরোনো পাসওয়ার্ড ছাড়াই অ্যাডমিন প্যানেলে প্রবেশ করতে পারবেন এবং Settings থেকে নতুন PIN/পাসওয়ার্ড সেট করতে পারবেন।
                <br />
                ২. অথবা নিচে আপনার অ্যাডমিন ইমেইল দিলে Firebase থেকে নিরাপদ পাসওয়ার্ড রিসেট লিংক পাঠানো হবে।
              </p>
            </div>

            <button
              type="button"
              disabled={isGoogleLoading}
              onClick={handleGoogleAdminLogin}
              className="w-full py-3.5 px-4 bg-emerald-600 hover:bg-emerald-700 text-white font-bold text-xs rounded-xl shadow-sm transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <ShieldCheck className="w-4 h-4" />
              <span>
                {isGoogleLoading
                  ? 'Google অ্যাকাউন্ট যাচাই হচ্ছে...'
                  : `সরাসরি Google দিয়ে অ্যাডমিনে প্রবেশ করুন (${PRIMARY_OWNER_ADMIN_EMAIL})`}
              </span>
            </button>

            {resetError && (
              <div className="p-3 rounded-2xl bg-rose-50 border border-rose-300 text-rose-900 text-xs font-medium flex items-start gap-2">
                <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                <span className="leading-snug">{resetError}</span>
              </div>
            )}

            {resetSuccessMsg && (
              <div className="p-3 rounded-2xl bg-emerald-50 border border-emerald-300 text-emerald-900 text-xs font-medium flex items-start gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                <span className="leading-snug">{resetSuccessMsg}</span>
              </div>
            )}

            <form onSubmit={handleSendResetEmail} className="space-y-3 text-xs pt-2 border-t border-slate-100">
              <div>
                <label className="font-bold text-slate-800 block mb-1">
                  অনুমোদিত অ্যাডমিন Gmail ঠিকানা
                </label>
                <input
                  type="email"
                  required
                  value={resetEmail}
                  onChange={e => setResetEmail(e.target.value)}
                  placeholder={PRIMARY_OWNER_ADMIN_EMAIL}
                  className="w-full py-3 px-4 bg-slate-50 border border-slate-300 rounded-xl text-xs font-medium text-slate-900 focus:bg-white focus:border-blue-900 focus:outline-none transition-all"
                />
              </div>

              <button
                type="submit"
                disabled={isSendingReset}
                className="w-full py-3 bg-blue-900 hover:bg-blue-950 text-white font-bold rounded-xl text-xs shadow-sm transition-all flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
              >
                <Mail className="w-4 h-4 text-amber-400" />
                <span>{isSendingReset ? 'রিসেট ইমেইল পাঠানো হচ্ছে...' : 'ইমেইলে পাসওয়ার্ড রিসেট লিংক পাঠান'}</span>
              </button>
            </form>
          </div>
        )}

        {/* Footer Security Seal */}
        <div className="text-center py-2.5 bg-slate-50/80 border-t border-slate-100">
          <span className="text-[10px] text-slate-400">
            TutorHat Central Security System · সংরক্ষিত অ্যাডমিন প্যানেল
          </span>
        </div>
      </div>
    </div>
  );
};
