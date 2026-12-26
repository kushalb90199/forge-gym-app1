import { useState } from 'react';
import type { FormEvent } from 'react';
import {
  GoogleAuthProvider,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
} from 'firebase/auth';
import { motion } from 'framer-motion';
import {
  AlertCircle,
  Briefcase,
  CheckCircle2,
  Crown,
  Dumbbell,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  Moon,
  Shield,
  ShieldCheck,
  Sun,
  User,
} from 'lucide-react';
import { auth, clipStr, ROLE_META } from '../firebase';
import type { UserRole } from '../firebase';

interface LoginPageProps {
  isLight: boolean;
  gymName?: string;
  externalError?: string | null;
  onClearExternalError?: () => void;
  onToggleTheme: () => void;
  onRoleLoginIntent: (role: UserRole) => void;
  onGoToSignup: () => void;
}

const ROLE_OPTIONS: Array<{ id: UserRole; label: string; icon: typeof User }> = [
  { id: 'client', label: 'Client', icon: User },
  { id: 'coach', label: 'Coach', icon: Dumbbell },
  { id: 'manager', label: 'Manager', icon: Briefcase },
  { id: 'owner', label: 'Owner', icon: Crown },
  { id: 'admin', label: 'Admin', icon: Shield },
];

function mapLoginError(err: unknown): { message: string; isEmailDisabled?: boolean } {
  const code =
    typeof err === 'object' && err !== null && 'code' in err ? String((err as { code?: unknown }).code) : '';
  switch (code) {
    case 'auth/operation-not-allowed':
      return {
        message:
          'Email/Password sign-in is not enabled yet in your Firebase Console. Go to Authentication → Sign-in method → enable "Email/Password", or use "Continue with Google" below.',
        isEmailDisabled: true,
      };
    case 'auth/invalid-credential':
    case 'auth/wrong-password':
    case 'auth/user-not-found':
      return { message: 'Incorrect email or password. Please check your details and try again.' };
    case 'auth/invalid-email':
      return { message: 'Please enter a valid email address.' };
    case 'auth/too-many-requests':
      return { message: 'Too many attempts. Please wait a minute and try again.' };
    case 'auth/popup-closed-by-user':
      return { message: 'Google sign-in popup was closed before completing.' };
    case 'auth/popup-blocked':
      return { message: 'Popup was blocked by your browser. Please allow popups and retry.' };
    case 'auth/network-request-failed':
      return { message: 'Network error. Check your internet connection and try again.' };
    default:
      return {
        message: err instanceof Error ? err.message : 'Sign in failed. Please try again.',
      };
  }
}

export function LoginPage({
  isLight,
  gymName = 'FORGE',
  externalError,
  onClearExternalError,
  onToggleTheme,
  onRoleLoginIntent,
  onGoToSignup,
}: LoginPageProps) {
  const [selectedRole, setSelectedRole] = useState<UserRole>('client');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [emailDisabledHint, setEmailDisabledHint] = useState(false);
  const [info, setInfo] = useState<string | null>(null);

  const activeError = error || externalError || null;

  const resetMessages = () => {
    setError(null);
    setEmailDisabledHint(false);
    setInfo(null);
    onClearExternalError?.();
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    resetMessages();

    const cleanEmail = clipStr(email, 120).toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }

    onRoleLoginIntent(selectedRole);
    setBusy(true);
    try {
      await signInWithEmailAndPassword(auth, cleanEmail, password);
    } catch (err) {
      const mapped = mapLoginError(err);
      setError(mapped.message);
      setEmailDisabledHint(Boolean(mapped.isEmailDisabled));
    } finally {
      setBusy(false);
    }
  };

  const handleGoogle = async () => {
    resetMessages();
    onRoleLoginIntent(selectedRole);
    setBusy(true);
    try {
      const provider = new GoogleAuthProvider();
      await signInWithPopup(auth, provider);
    } catch (err) {
      const mapped = mapLoginError(err);
      setError(mapped.message);
    } finally {
      setBusy(false);
    }
  };

  const handleForgot = async () => {
    resetMessages();
    const cleanEmail = clipStr(email, 120).toLowerCase();
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setError('Enter your email address first, then click Forgot password.');
      return;
    }
    setBusy(true);
    try {
      await sendPasswordResetEmail(auth, cleanEmail);
      setInfo(`Password reset link sent to ${cleanEmail}. Check your inbox.`);
    } catch (err) {
      const mapped = mapLoginError(err);
      setError(mapped.message);
      setEmailDisabledHint(Boolean(mapped.isEmailDisabled));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="forge-shell min-h-screen bg-[#09090B] text-zinc-100 flex items-center justify-center p-4 sm:p-6 lg:p-8 relative overflow-hidden">
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -top-40 -right-40 w-[480px] h-[480px] rounded-full bg-[#C6FF3E]/[0.08] blur-[120px]"
      />
      <div
        aria-hidden="true"
        className="pointer-events-none fixed -bottom-40 -left-40 w-[420px] h-[420px] rounded-full bg-amber-300/[0.06] blur-[120px]"
      />

      <button
        type="button"
        onClick={onToggleTheme}
        title={isLight ? 'Switch to Dark Mode' : 'Switch to Light Mode'}
        aria-label={isLight ? 'Switch to Dark Mode' : 'Switch to Light Mode'}
        className="forge-theme-toggle fixed top-4 right-4 z-20 w-10 h-10 grid place-items-center rounded-xl bg-white/[0.05] border border-white/[0.09] hover:bg-white/[0.1]"
      >
        {isLight ? <Moon className="w-[18px] h-[18px]" /> : <Sun className="w-[18px] h-[18px] text-[#FDE047]" />}
      </button>

      <motion.div
        key="login-page"
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
        className="relative z-10 w-full max-w-[1040px] grid lg:grid-cols-12 rounded-[32px] overflow-hidden border border-white/[0.08] bg-[#141416] shadow-2xl shadow-black/50"
      >
        {/* Left Hero */}
        <div className="on-photo hidden lg:flex lg:col-span-5 relative flex-col justify-between p-9 overflow-hidden">
          <img
            src="https://images.unsplash.com/photo-1534438327276-14e5300c3a48?auto=format&fit=crop&w=1400&q=85"
            alt="FORGE modern gym floor"
            className="absolute inset-0 w-full h-full object-cover"
          />
          <div className="absolute inset-0 bg-gradient-to-t from-black/95 via-black/60 to-black/35" />

          <div className="relative z-10 flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-[#C6FF3E] grid place-items-center shadow-[0_0_28px_rgba(198,255,62,0.35)]">
              <Dumbbell className="w-6 h-6 text-black" strokeWidth={2.6} />
            </div>
            <div>
              <div className="photo-title font-display text-[26px] leading-none tracking-wide text-white">
                {gymName.toUpperCase()}
                <span className="text-[#C6FF3E]">.</span>
              </div>
              <div className="text-[9px] tracking-[0.34em] text-zinc-300 font-bold mt-1">
                GYM MANAGEMENT OS
              </div>
            </div>
          </div>

          <div className="relative z-10">
            <span className="inline-flex items-center gap-2 px-3 py-1 rounded-full bg-black/50 border border-white/15 text-[11px] font-bold text-[#C6FF3E] tracking-wide">
              <ShieldCheck className="w-3.5 h-3.5" /> ROLE-PROTECTED ACCESS
            </span>
            <h1 className="photo-title font-display text-[48px] leading-[0.95] text-white mt-4">
              STRONGER<br />
              EVERY<br />
              <span className="text-[#C6FF3E]">SESSION.</span>
            </h1>
            <p className="text-sm text-zinc-300 mt-4 leading-relaxed">
              Sign in with your assigned role to access your live {gymName} dashboard.
            </p>
            <div className="grid grid-cols-3 gap-2 mt-6 pt-5 border-t border-white/15 text-center">
              <div className="rounded-2xl bg-black/50 border border-white/15 px-2 py-2.5">
                <p className="text-[10px] font-bold uppercase text-[#C6FF3E]">5 Roles</p>
                <p className="text-[10px] text-zinc-300 mt-0.5">RBAC Secured</p>
              </div>
              <div className="rounded-2xl bg-black/50 border border-white/15 px-2 py-2.5">
                <p className="text-[10px] font-bold uppercase text-[#C6FF3E]">Live Sync</p>
                <p className="text-[10px] text-zinc-300 mt-0.5">Real Data Only</p>
              </div>
              <div className="rounded-2xl bg-black/50 border border-white/15 px-2 py-2.5">
                <p className="text-[10px] font-bold uppercase text-[#C6FF3E]">INR Ready</p>
                <p className="text-[10px] text-zinc-300 mt-0.5">Receipts &amp; Dues</p>
              </div>
            </div>
          </div>
        </div>

        {/* Right Login Form */}
        <div className="lg:col-span-7 p-6 sm:p-9 lg:p-11 flex flex-col justify-center">
          <div className="flex lg:hidden items-center gap-2.5 mb-5">
            <div className="w-10 h-10 rounded-xl bg-[#C6FF3E] grid place-items-center">
              <Dumbbell className="w-5 h-5 text-black" strokeWidth={2.6} />
            </div>
            <div>
              <div className="font-display text-2xl leading-none tracking-wide">
                {gymName.toUpperCase()}
                <span className="text-[#C6FF3E]">.</span>
              </div>
              <div className="text-[9px] tracking-[0.3em] text-zinc-500 font-bold mt-0.5">
                GYM MANAGEMENT OS
              </div>
            </div>
          </div>

          <h2 className="font-display text-3xl sm:text-4xl tracking-wide leading-none">
            SIGN IN
          </h2>
          <p className="text-sm text-zinc-400 mt-2">
            Select your role, then enter your email and password.
          </p>

          {/* 5 Role Selector Tabs */}
          <div className="mt-6">
            <div
              role="tablist"
              aria-label="Login role selector"
              className="grid grid-cols-3 sm:grid-cols-5 gap-1.5 p-1.5 rounded-2xl bg-white/[0.04] border border-white/[0.08]"
            >
              {ROLE_OPTIONS.map(opt => {
                const Icon = opt.icon;
                const active = selectedRole === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => {
                      setSelectedRole(opt.id);
                      resetMessages();
                    }}
                    className={`flex flex-col items-center justify-center gap-1 py-2.5 px-2 rounded-xl text-[11px] font-extrabold tracking-wide transition ${
                      active
                        ? 'bg-[#C6FF3E] text-black shadow-[0_6px_18px_-6px_rgba(198,255,62,0.5)]'
                        : 'text-zinc-400 hover:text-white hover:bg-white/[0.05]'
                    }`}
                  >
                    <Icon className="w-4 h-4" strokeWidth={active ? 2.6 : 2} />
                    {opt.label}
                  </button>
                );
              })}
            </div>
          </div>

          {activeError && (
            <div className="mt-4 rounded-2xl border border-red-400/30 bg-red-400/10 px-4 py-3 text-xs text-red-300 flex gap-2.5 items-start">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold leading-relaxed">{activeError}</p>
                {emailDisabledHint && (
                  <p className="mt-1.5 opacity-90 leading-relaxed">
                    Firebase Console → Authentication → Sign-in method → Email/Password → Enable &amp; Save.
                  </p>
                )}
              </div>
            </div>
          )}
          {info && (
            <div className="mt-4 rounded-2xl border border-lime-400/30 bg-lime-400/15 px-4 py-3 text-xs text-lime-300 flex gap-2.5 items-start">
              <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5" />
              <p className="font-semibold leading-relaxed">{info}</p>
            </div>
          )}

          <form onSubmit={e => void handleSubmit(e)} className="mt-5 space-y-4">
            <div>
              <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                Email address
              </label>
              <div className="mt-1.5 flex items-center gap-2.5 rounded-xl bg-white/[0.04] border border-white/[0.09] px-3.5 py-3 focus-within:border-[#C6FF3E]/60 transition">
                <Mail className="w-4 h-4 text-zinc-500 shrink-0" />
                <input
                  type="email"
                  required
                  maxLength={120}
                  autoComplete="email"
                  value={email}
                  onChange={e => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="bg-transparent text-sm w-full placeholder:text-zinc-600"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                  Password
                </label>
                <button
                  type="button"
                  onClick={() => void handleForgot()}
                  className="text-[11px] font-bold text-[#C6FF3E] hover:underline"
                >
                  Forgot password?
                </button>
              </div>
              <div className="mt-1.5 flex items-center gap-2.5 rounded-xl bg-white/[0.04] border border-white/[0.09] px-3.5 py-3 focus-within:border-[#C6FF3E]/60 transition">
                <Lock className="w-4 h-4 text-zinc-500 shrink-0" />
                <input
                  type={showPass ? 'text' : 'password'}
                  required
                  minLength={6}
                  maxLength={128}
                  autoComplete="current-password"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder="Enter your password"
                  className="bg-transparent text-sm w-full placeholder:text-zinc-600"
                />
                <button
                  type="button"
                  onClick={() => setShowPass(s => !s)}
                  aria-label={showPass ? 'Hide password' : 'Show password'}
                  className="text-zinc-500 hover:text-white transition"
                >
                  {showPass ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <button
              type="submit"
              disabled={busy}
              className="w-full py-3.5 rounded-xl bg-[#C6FF3E] text-black text-sm font-extrabold hover:bg-[#D4FF6B] shadow-[0_8px_24px_rgba(198,255,62,0.25)] disabled:opacity-60 flex items-center justify-center gap-2 transition"
            >
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : `Sign In as ${ROLE_META[selectedRole].label}`}
            </button>
          </form>

          <p className="mt-5 text-center text-sm text-zinc-400">
            Don&apos;t have an account?{' '}
            <button
              type="button"
              onClick={() => {
                resetMessages();
                onGoToSignup();
              }}
              className="font-bold text-[#C6FF3E] hover:underline"
            >
              Create account
            </button>
          </p>

          <div className="my-5 flex items-center gap-3">
            <span className="h-px flex-1 bg-white/[0.08]" />
            <span className="text-[10px] font-bold tracking-[0.2em] uppercase text-zinc-500">OR</span>
            <span className="h-px flex-1 bg-white/[0.08]" />
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={() => void handleGoogle()}
            className="w-full py-3 rounded-xl border border-white/[0.1] bg-white/[0.04] hover:bg-white/[0.09] text-sm font-bold flex items-center justify-center gap-2.5 disabled:opacity-60 transition"
          >
            <svg className="w-4 h-4" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.49 12.27c0-.85-.08-1.68-.22-2.48H12v4.69h6.44a5.5 5.5 0 0 1-2.39 3.61v3h3.87c2.26-2.09 3.57-5.17 3.57-8.82z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.07 7.93-2.91l-3.87-3c-1.07.72-2.44 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.28v3.11A12 12 0 0 0 12 24z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.29A7.18 7.18 0 0 1 4.9 12c0-.79.14-1.56.38-2.29V6.6H1.28A12 12 0 0 0 0 12c0 1.94.46 3.77 1.28 5.4l4-3.11z"
              />
              <path
                fill="#EA4335"
                d="M12 4.76c1.76 0 3.34.6 4.58 1.79l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.6l4 3.11c.95-2.84 3.6-4.95 6.72-4.95z"
              />
            </svg>
            Continue with Google as {ROLE_META[selectedRole].label}
          </button>
        </div>
      </motion.div>
    </div>
  );
}
