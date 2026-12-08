import { AlertCircle, ArrowLeft, KeyRound, Lock, ShieldCheck } from 'lucide-react';
import { useState } from 'react';
import {
  AUTHORIZED_OWNER_EMAIL,
  claimOwnerAccess,
  loginLocal,
  verifyAdminAuthorization,
} from '../lib/api';
import { getSupabaseClient } from '../lib/supabase';
import type { AuthUser, IntegrationStatus } from '../types/music';

interface AdminLoginPageProps {
  integrationStatus: IntegrationStatus | null;
  onAuthorizedOwnerLogin: (user: AuthUser, token: string) => void;
  onBackHome: () => void;
}

export function AdminLoginPage({
  integrationStatus,
  onAuthorizedOwnerLogin,
  onBackHome,
}: AdminLoginPageProps) {
  const [email, setEmail] = useState(AUTHORIZED_OWNER_EMAIL);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [setupMode, setSetupMode] = useState(false);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const showOwnerClaimOption =
    integrationStatus !== null &&
    !integrationStatus.supabaseConfigured &&
    !integrationStatus.ownerClaimed;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      const cleanEmail = email.trim().toLowerCase();
      if (cleanEmail !== AUTHORIZED_OWNER_EMAIL) {
        throw new Error(
          `Access denied. Only ${AUTHORIZED_OWNER_EMAIL} is authorized to access the Owner Admin Dashboard.`
        );
      }

      const supabase = getSupabaseClient();

      // 1. Authenticate via Supabase Auth when configured
      if (supabase && integrationStatus?.supabaseConfigured) {
        const { data, error: signInErr } = await supabase.auth.signInWithPassword({
          email: cleanEmail,
          password,
        });
        if (signInErr) throw signInErr;
        if (!data.session?.access_token) {
          throw new Error('Supabase did not return an active session token.');
        }

        // 2. Verify authorization against public.admin_users on the server
        try {
          const check = await verifyAdminAuthorization(data.session.access_token);
          if (!check.authorized) {
            await supabase.auth.signOut();
            throw new Error('Account is not authorized in public.admin_users.');
          }
          onAuthorizedOwnerLogin(check.user, data.session.access_token);
          return;
        } catch (verifyErr) {
          await supabase.auth.signOut();
          throw verifyErr;
        }
      }

      // 2. Local preview / server-verified auth flow
      if (setupMode) {
        if (password !== confirmPassword) {
          throw new Error('Passwords do not match.');
        }
        const claimed = await claimOwnerAccess(cleanEmail, password);
        const check = await verifyAdminAuthorization(claimed.token);
        onAuthorizedOwnerLogin(check.user, claimed.token);
        return;
      }

      const res = await loginLocal(cleanEmail, password);
      const check = await verifyAdminAuthorization(res.token);
      if (!check.authorized) {
        throw new Error('Account is not authorized in public.admin_users.');
      }
      onAuthorizedOwnerLogin(check.user, res.token);
    } catch (err) {
      const apiErr = err as Error & { code?: string };
      if (apiErr.code === 'OWNER_NOT_CLAIMED') {
        setSetupMode(true);
      }
      setError(apiErr.message || 'Owner authentication failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto flex max-w-lg flex-col px-4 py-14 sm:px-6">
      <button
        type="button"
        onClick={onBackHome}
        className="mb-6 inline-flex items-center gap-2 self-start text-xs font-medium text-zinc-400 hover:text-[#D4AF37] transition-colors cursor-pointer"
      >
        <ArrowLeft className="h-3.5 w-3.5" />
        Return to Public Catalog
      </button>

      <div className="rounded-2xl border border-[#D4AF37]/30 bg-[#121216] p-6 sm:p-8 shadow-2xl">
        <div className="border-b border-white/10 pb-5">
          <p className="text-xs font-medium text-[#D4AF37]">
            G-Best Sound · Owner-Only Access Portal
          </p>
          <h1 className="mt-1.5 font-display text-2xl font-bold text-white">
            {setupMode ? 'Claim Owner Admin Access' : 'Owner Admin Login'}
          </h1>
          <p className="mt-1 text-xs leading-relaxed text-zinc-400">
            {setupMode
              ? `Create the owner password for ${AUTHORIZED_OWNER_EMAIL} to unlock /admin.`
              : `Sign in with Supabase Authentication to verify ${AUTHORIZED_OWNER_EMAIL} against public.admin_users.`}
          </p>
        </div>

        {showOwnerClaimOption ? (
          <div className="mt-5 flex gap-1 rounded-lg border border-white/10 bg-[#09090B] p-1">
            <button
              type="button"
              onClick={() => {
                setSetupMode(false);
                setError(null);
              }}
              className={`flex-1 rounded-md px-3 py-2 text-xs font-medium transition-colors cursor-pointer ${
                !setupMode ? 'bg-[#D4AF37] text-[#09090B] font-semibold' : 'text-zinc-300 hover:text-white'
              }`}
            >
              Admin Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setSetupMode(true);
                setError(null);
              }}
              className={`flex-1 rounded-md px-3 py-2 text-xs font-medium transition-colors cursor-pointer ${
                setupMode ? 'bg-[#D4AF37] text-[#09090B] font-semibold' : 'text-zinc-300 hover:text-white'
              }`}
            >
              First-Run Setup
            </button>
          </div>
        ) : null}

        <form onSubmit={handleSubmit} className="mt-6 space-y-4">
          <div>
            <label htmlFor="admin-email" className="block text-xs font-medium text-zinc-300">
              Authorized Owner Email
            </label>
            <input
              id="admin-email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder={AUTHORIZED_OWNER_EMAIL}
              className="mt-1.5 w-full rounded-lg border border-white/15 bg-[#09090B] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-[#D4AF37] focus:outline-none"
            />
          </div>

          <div>
            <label htmlFor="admin-password" className="block text-xs font-medium text-zinc-300">
              Password
            </label>
            <input
              id="admin-password"
              type="password"
              required
              minLength={setupMode ? 8 : 6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={setupMode ? 'Minimum 8 characters' : 'Enter owner password'}
              className="mt-1.5 w-full rounded-lg border border-white/15 bg-[#09090B] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-[#D4AF37] focus:outline-none"
            />
          </div>

          {setupMode ? (
            <div>
              <label htmlFor="admin-confirm" className="block text-xs font-medium text-zinc-300">
                Confirm Owner Password
              </label>
              <input
                id="admin-confirm"
                type="password"
                required
                minLength={8}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder="Re-enter owner password"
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

          <button
            type="submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#D4AF37] px-4 py-3 text-sm font-semibold text-[#09090B] hover:bg-[#E5C158] disabled:opacity-50 transition-colors cursor-pointer"
          >
            {setupMode ? <KeyRound className="h-4 w-4" /> : <Lock className="h-4 w-4" />}
            {loading
              ? 'Verifying public.admin_users...'
              : setupMode
                ? 'Claim Owner Access & Open /admin'
                : 'Sign In to /admin Dashboard'}
          </button>
        </form>

        <div className="mt-6 flex items-start gap-2.5 border-t border-white/10 pt-5 text-xs text-zinc-400">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#D4AF37]" />
          <p className="leading-relaxed">
            Authorization checks both Supabase Auth identity and active{' '}
            <span className="font-mono text-zinc-200">public.admin_users</span> membership for{' '}
            <span className="text-white">{AUTHORIZED_OWNER_EMAIL}</span>. Ordinary users cannot access{' '}
            <span className="font-mono text-zinc-200">/admin</span>.
          </p>
        </div>
      </div>
    </div>
  );
}
