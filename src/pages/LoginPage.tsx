import { AlertCircle, KeyRound, Lock, ShieldCheck, UserPlus } from 'lucide-react';
import { useState } from 'react';
import {
  AUTHORIZED_OWNER_EMAIL,
  claimOwnerAccess,
  loginLocal,
  registerLocal,
  verifyAdminAuthorization,
} from '../lib/api';
import { getSupabaseClient } from '../lib/supabase';
import type { AuthUser, IntegrationStatus } from '../types/music';

interface LoginPageProps {
  integrationStatus: IntegrationStatus | null;
  onAuthenticated: (user: AuthUser, token: string) => void;
  onOpenAdminLogin: () => void;
}

export function LoginPage({ integrationStatus, onAuthenticated, onOpenAdminLogin }: LoginPageProps) {
  const [mode, setMode] = useState<'signin' | 'register' | 'owner-setup'>('signin');
  const [email, setEmail] = useState('');
  const [name, setName] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const showOwnerClaimOption =
    integrationStatus !== null &&
    !integrationStatus.supabaseConfigured &&
    !integrationStatus.ownerClaimed;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setNotice(null);
    setLoading(true);

    try {
      const cleanEmail = email.trim().toLowerCase();
      const supabase = getSupabaseClient();

      // Supabase Auth path when VITE_SUPABASE_URL & VITE_SUPABASE_ANON_KEY are configured
      if (supabase && integrationStatus?.supabaseConfigured) {
        if (mode === 'register') {
          if (cleanEmail === AUTHORIZED_OWNER_EMAIL) {
            throw new Error('The authorized owner account cannot be created through public listener registration.');
          }
          const { data, error: signUpErr } = await supabase.auth.signUp({
            email: cleanEmail,
            password,
            options: { data: { full_name: name.trim() || cleanEmail.split('@')[0] } },
          });
          if (signUpErr) throw signUpErr;
          if (!data.session) {
            setNotice('Account created. Check your email inbox to confirm your address before signing in.');
            setMode('signin');
            return;
          }
          onAuthenticated(
            {
              email: cleanEmail,
              name: name.trim() || cleanEmail.split('@')[0],
              role: 'listener',
              provider: 'supabase',
            },
            data.session.access_token
          );
          return;
        }

        const { data, error: signInErr } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
        });
        if (signInErr) throw signInErr;
        if (!data.session || !data.user?.email) {
          throw new Error('Supabase did not return an active session.');
        }

        const userEmail = data.user.email.toLowerCase();
        if (userEmail === AUTHORIZED_OWNER_EMAIL) {
          const check = await verifyAdminAuthorization(data.session.access_token);
          onAuthenticated(check.user, data.session.access_token);
          return;
        }

        onAuthenticated(
          {
            email: userEmail,
            name:
              (typeof data.user.user_metadata?.full_name === 'string' && data.user.user_metadata.full_name) ||
              userEmail.split('@')[0],
            role: 'listener',
            provider: 'supabase',
          },
          data.session.access_token
        );
        return;
      }

      // Server-verified local auth path
      if (mode === 'owner-setup') {
        if (cleanEmail !== AUTHORIZED_OWNER_EMAIL) {
          throw new Error(`Owner setup is strictly restricted to ${AUTHORIZED_OWNER_EMAIL}.`);
        }
        if (password !== confirmPassword) {
          throw new Error('Passwords do not match.');
        }
        const res = await claimOwnerAccess(cleanEmail, password);
        onAuthenticated(res.user, res.token);
        return;
      }

      if (mode === 'register') {
        const res = await registerLocal(cleanEmail, name.trim(), password);
        onAuthenticated(res.user, res.token);
        return;
      }

      const res = await loginLocal(cleanEmail, password);
      if (res.user.email.toLowerCase() === AUTHORIZED_OWNER_EMAIL) {
        const check = await verifyAdminAuthorization(res.token);
        onAuthenticated(check.user, res.token);
        return;
      }
      onAuthenticated(res.user, res.token);
    } catch (err) {
      const apiErr = err as Error & { code?: string };
      if (apiErr.code === 'OWNER_NOT_CLAIMED') {
        setMode('owner-setup');
        setEmail(AUTHORIZED_OWNER_EMAIL);
      }
      setError(apiErr.message || 'Authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto flex max-w-lg flex-col px-4 py-14 sm:px-6">
      <div className="rounded-2xl border border-white/10 bg-[#121216] p-6 sm:p-8 shadow-2xl">
        <div className="border-b border-white/10 pb-5">
          <p className="text-xs font-medium text-[#D4AF37]">G-Creative Official Music</p>
          <h1 className="mt-1.5 font-display text-2xl font-bold text-white">
            {mode === 'register'
              ? 'Create Listener Account'
              : mode === 'owner-setup'
                ? 'Owner First-Run Studio Setup'
                : 'Account Sign In'}
          </h1>
          <p className="mt-1 text-xs leading-relaxed text-zinc-400">
            {mode === 'owner-setup'
              ? `Claim exclusive Owner Admin Dashboard access for ${AUTHORIZED_OWNER_EMAIL}.`
              : 'Listeners can save playlists and access purchases. Studio upload access is strictly limited to the authorized owner.'}
          </p>
        </div>

        {/* Mode Switcher */}
        <div className="mt-5 flex flex-wrap gap-1 rounded-lg border border-white/10 bg-[#09090B] p-1">
          <button
            type="button"
            onClick={() => {
              setMode('signin');
              setError(null);
            }}
            className={`flex-1 rounded-md px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              mode === 'signin'
                ? 'bg-[#D4AF37] text-[#09090B] font-semibold'
                : 'text-zinc-300 hover:text-white'
            }`}
          >
            Sign In
          </button>
          <button
            type="button"
            onClick={() => {
              setMode('register');
              setError(null);
            }}
            className={`flex-1 rounded-md px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
              mode === 'register'
                ? 'bg-[#D4AF37] text-[#09090B] font-semibold'
                : 'text-zinc-300 hover:text-white'
            }`}
          >
            Listener Sign Up
          </button>
          {showOwnerClaimOption ? (
            <button
              type="button"
              onClick={() => {
                setMode('owner-setup');
                setEmail(AUTHORIZED_OWNER_EMAIL);
                setError(null);
              }}
              className={`flex-1 rounded-md px-3 py-2 text-xs font-medium transition-colors whitespace-nowrap cursor-pointer ${
                mode === 'owner-setup'
                  ? 'bg-[#D4AF37] text-[#09090B] font-semibold'
                  : 'text-zinc-300 hover:text-white'
              }`}
            >
              Owner Setup
            </button>
          ) : null}
        </div>

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          {mode === 'register' ? (
            <div>
              <label htmlFor="auth-name" className="block text-xs font-medium text-zinc-300">
                Display Name
              </label>
              <input
                id="auth-name"
                type="text"
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your name"
                className="mt-1.5 w-full rounded-lg border border-white/15 bg-[#09090B] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-[#D4AF37] focus:outline-none"
              />
            </div>
          ) : null}

          <div>
            <label htmlFor="auth-email" className="block text-xs font-medium text-zinc-300">
              Email Address
            </label>
            <input
              id="auth-email"
              type="email"
              required
              value={email}
              readOnly={mode === 'owner-setup'}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={mode === 'owner-setup' ? AUTHORIZED_OWNER_EMAIL : 'you@example.com'}
              className="mt-1.5 w-full rounded-lg border border-white/15 bg-[#09090B] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-[#D4AF37] focus:outline-none read-only:text-[#D4AF37]"
            />
          </div>

          <div>
            <label htmlFor="auth-password" className="block text-xs font-medium text-zinc-300">
              Password
            </label>
            <input
              id="auth-password"
              type="password"
              required
              minLength={mode === 'owner-setup' ? 8 : 6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={mode === 'owner-setup' ? 'Minimum 8 characters' : 'Enter password'}
              className="mt-1.5 w-full rounded-lg border border-white/15 bg-[#09090B] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-[#D4AF37] focus:outline-none"
            />
          </div>

          {mode === 'owner-setup' ? (
            <div>
              <label htmlFor="auth-confirm" className="block text-xs font-medium text-zinc-300">
                Confirm Owner Password
              </label>
              <input
                id="auth-confirm"
                type="password"
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter password"
                className="mt-1.5 w-full rounded-lg border border-white/15 bg-[#09090B] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-[#D4AF37] focus:outline-none"
              />
            </div>
          ) : null}

          {error ? (
            <div className="flex items-start gap-2 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-200">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
              <span>{error}</span>
            </div>
          ) : null}

          {notice ? (
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-200">
              {notice}
            </div>
          ) : null}

          <button
            type="submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#D4AF37] px-4 py-3 text-sm font-semibold text-[#09090B] hover:bg-[#E5C158] disabled:opacity-50 transition-colors cursor-pointer"
          >
            {mode === 'register' ? (
              <UserPlus className="h-4 w-4" />
            ) : mode === 'owner-setup' ? (
              <KeyRound className="h-4 w-4" />
            ) : (
              <Lock className="h-4 w-4" />
            )}
            {loading
              ? 'Verifying...'
              : mode === 'register'
                ? 'Create Listener Account'
                : mode === 'owner-setup'
                  ? 'Claim Owner Studio Access'
                  : 'Sign In'}
          </button>
        </form>

        <div className="mt-6 space-y-3 border-t border-white/10 pt-5 text-xs text-zinc-400">
          <div className="flex items-start gap-2.5">
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#D4AF37]" />
            <p className="leading-relaxed">
              Authorized Owner Guard: Music uploads, album artwork publishing, pricing changes, and
              revenue analytics are strictly locked to <span className="text-white">{AUTHORIZED_OWNER_EMAIL}</span>.
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenAdminLogin}
            className="text-xs font-medium text-[#D4AF37] hover:underline cursor-pointer"
          >
            Open Dedicated Owner Admin Login (/admin/login)
          </button>
        </div>
      </div>
    </div>
  );
}
