import { useState } from 'react';
import type { FormEvent } from 'react';
import { createUserWithEmailAndPassword, updateProfile } from 'firebase/auth';
import { motion } from 'framer-motion';
import {
  AlertCircle,
  Dumbbell,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  Moon,
  ShieldCheck,
  Sun,
  User,
} from 'lucide-react';
import { auth, clipStr } from '../firebase';
import type { UserRole } from '../firebase';

interface SignupPageProps {
  isLight: boolean;
  gymName?: string;
  onToggleTheme: () => void;
  onSignupMeta: (meta: { displayName: string }) => void;
  onRoleLoginIntent: (role: UserRole) => void;
  onGoToLogin: () => void;
}

function mapSignupError(err: unknown): { message: string; isEmailDisabled?: boolean } {
  const code =
    typeof err === 'object' && err !== null && 'code' in err ? String((err as { code?: unknown }).code) : '';
  switch (code) {
    case 'auth/operation-not-allowed':
      return {
        message:
          'Email/Password sign-up is not enabled yet in your Firebase Console. Go to Authentication → Sign-in method → enable "Email/Password".',
        isEmailDisabled: true,
      };
    case 'auth/email-already-in-use':
      return { message: 'An account with this email already exists. Click "Sign in" below.' };
    case 'auth/weak-password':
      return { message: 'Password must be at least 6 characters long.' };
    case 'auth/invalid-email':
      return { message: 'Please enter a valid email address.' };
    case 'auth/network-request-failed':
      return { message: 'Network error. Check your internet connection and try again.' };
    default:
      return {
        message: err instanceof Error ? err.message : 'Could not create account. Please try again.',
      };
  }
}

export function SignupPage({
  isLight,
  gymName = 'FORGE',
  onToggleTheme,
  onSignupMeta,
  onRoleLoginIntent,
  onGoToLogin,
}: SignupPageProps) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPass, setShowPass] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [emailDisabledHint, setEmailDisabledHint] = useState(false);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setEmailDisabledHint(false);

    const cleanName = clipStr(name, 80);
    const cleanEmail = clipStr(email, 120).toLowerCase();

    if (!cleanName) {
      setError('Please enter your full name.');
      return;
    }
    if (!cleanEmail || !cleanEmail.includes('@')) {
      setError('Please enter a valid email address.');
      return;
    }
    if (password.length < 6) {
      setError('Password must be at least 6 characters long.');
      return;
    }

    onSignupMeta({ displayName: cleanName });
    onRoleLoginIntent('client');
    setBusy(true);
    try {
      const cred = await createUserWithEmailAndPassword(auth, cleanEmail, password);
      await updateProfile(cred.user, { displayName: cleanName });
    } catch (err) {
      const mapped = mapSignupError(err);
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
        key="signup-page"
        initial={{ opacity: 0, y: 18 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.32, ease: [0.22, 1, 0.36, 1] }}
        className="relative z-10 w-full max-w-[1000px] grid lg:grid-cols-12 rounded-[32px] overflow-hidden border border-white/[0.08] bg-[#141416] shadow-2xl shadow-black/50"
      >
        {/* Left Hero */}
        <div className="on-photo hidden lg:flex lg:col-span-5 relative flex-col justify-between p-9 overflow-hidden">
          <img
            src="https://images.unsplash.com/photo-1517836357463-d25dfeac3438?auto=format&fit=crop&w=1400&q=85"
            alt="FORGE strength training"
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
              <ShieldCheck className="w-3.5 h-3.5" /> NEW CLIENT ACCESS
            </span>
            <h1 className="photo-title font-display text-[48px] leading-[0.95] text-white mt-4">
              JOIN<br />
              THE<br />
              <span className="text-[#C6FF3E]">{gymName.toUpperCase()}.</span>
            </h1>
            <p className="text-sm text-zinc-300 mt-4 leading-relaxed">
              Create your client account. After registration, our front desk approves your account and activates your chosen plan &amp; coach.
            </p>
            <div className="grid grid-cols-3 gap-2 mt-6 pt-5 border-t border-white/15 text-center">
              <div className="rounded-2xl bg-black/50 border border-white/15 px-2 py-2.5">
                <p className="text-[10px] font-bold uppercase text-[#C6FF3E]">Step 1</p>
                <p className="text-[10px] text-zinc-300 mt-0.5">Sign Up</p>
              </div>
              <div className="rounded-2xl bg-black/50 border border-white/15 px-2 py-2.5">
                <p className="text-[10px] font-bold uppercase text-[#C6FF3E]">Step 2</p>
                <p className="text-[10px] text-zinc-300 mt-0.5">Desk Approval</p>
              </div>
              <div className="rounded-2xl bg-black/50 border border-white/15 px-2 py-2.5">
                <p className="text-[10px] font-bold uppercase text-[#C6FF3E]">Step 3</p>
                <p className="text-[10px] text-zinc-300 mt-0.5">Start Training</p>
              </div>
            </div>
          </div>
        </div>

        {/* Right Sign Up Form */}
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

          <span className="inline-flex w-fit items-center gap-1.5 px-3 py-1 rounded-full bg-lime-400/15 border border-lime-400/25 text-lime-300 text-[10px] font-extrabold uppercase tracking-wider">
            Client Registration
          </span>
          <h2 className="font-display text-3xl sm:text-4xl tracking-wide leading-none mt-3">
            CREATE ACCOUNT
          </h2>
          <p className="text-sm text-zinc-400 mt-2">
            Sign up as a new Client. Staff accounts are created inside the dashboard by the Owner or Admin.
          </p>

          {error && (
            <div className="mt-4 rounded-2xl border border-red-400/30 bg-red-400/10 px-4 py-3 text-xs text-red-300 flex gap-2.5 items-start">
              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
              <div>
                <p className="font-semibold leading-relaxed">{error}</p>
                {emailDisabledHint && (
                  <p className="mt-1.5 opacity-90 leading-relaxed">
                    Firebase Console → Authentication → Sign-in method → Email/Password → Enable &amp; Save.
                  </p>
                )}
              </div>
            </div>
          )}

          <form onSubmit={e => void handleSubmit(e)} className="mt-6 space-y-4">
            <div>
              <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                Full name
              </label>
              <div className="mt-1.5 flex items-center gap-2.5 rounded-xl bg-white/[0.04] border border-white/[0.09] px-3.5 py-3 focus-within:border-[#C6FF3E]/60 transition">
                <User className="w-4 h-4 text-zinc-500 shrink-0" />
                <input
                  type="text"
                  required
                  maxLength={80}
                  autoComplete="name"
                  value={name}
                  onChange={e => setName(e.target.value)}
                  placeholder="Enter your full name"
                  className="bg-transparent text-sm w-full placeholder:text-zinc-600"
                />
              </div>
            </div>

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
              <label className="text-[11px] font-bold uppercase tracking-wider text-zinc-500">
                Password
              </label>
              <div className="mt-1.5 flex items-center gap-2.5 rounded-xl bg-white/[0.04] border border-white/[0.09] px-3.5 py-3 focus-within:border-[#C6FF3E]/60 transition">
                <Lock className="w-4 h-4 text-zinc-500 shrink-0" />
                <input
                  type={showPass ? 'text' : 'password'}
                  required
                  minLength={6}
                  maxLength={128}
                  autoComplete="new-password"
                  value={password}
                  onChange={e => setPassword(e.target.value)}
                  placeholder="Minimum 6 characters"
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
              {busy ? <Loader2 className="w-4 h-4 animate-spin" /> : 'Create Account'}
            </button>
          </form>

          <p className="mt-6 text-center text-sm text-zinc-400">
            Already have an account?{' '}
            <button
              type="button"
              onClick={onGoToLogin}
              className="font-bold text-[#C6FF3E] hover:underline"
            >
              Sign in
            </button>
          </p>
        </div>
      </motion.div>
    </div>
  );
}
