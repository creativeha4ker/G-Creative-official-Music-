import { AlertCircle, CheckCircle2, CreditCard, ExternalLink, Lock, X } from 'lucide-react';
import { useState } from 'react';
import { formatNaira, initializePaystackPayment, verifyPaystackPayment } from '../lib/api';
import type { AuthUser, IntegrationStatus, Song } from '../types/music';
import { ArtworkImage } from './ArtworkImage';

interface CheckoutModalProps {
  song: Song;
  user: AuthUser | null;
  token: string | null;
  integrationStatus: IntegrationStatus | null;
  onClose: () => void;
  onVerifiedPurchase: (songId: string, reference: string) => void;
}

export function CheckoutModal({
  song,
  user,
  token,
  integrationStatus,
  onClose,
  onVerifiedPurchase,
}: CheckoutModalProps) {
  const [email, setEmail] = useState(user?.email || '');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pendingRef, setPendingRef] = useState<string | null>(null);
  const [authorizationUrl, setAuthorizationUrl] = useState<string | null>(null);
  const [verifiedDone, setVerifiedDone] = useState(false);

  const handleInitialize = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setLoading(true);
    try {
      const result = await initializePaystackPayment(token, song.id, email.trim());
      setPendingRef(result.reference);
      setAuthorizationUrl(result.authorizationUrl);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to start Paystack payment.');
    } finally {
      setLoading(false);
    }
  };

  const handleVerify = async () => {
    if (!pendingRef) return;
    setError(null);
    setLoading(true);
    try {
      const res = await verifyPaystackPayment(pendingRef, song.id);
      if (res.verified) {
        setVerifiedDone(true);
        onVerifiedPurchase(song.id, pendingRef);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Payment verification failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="checkout-title"
    >
      <div className="w-full max-w-md rounded-xl border border-white/15 bg-[#121216] p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-4">
          <div>
            <h2 id="checkout-title" className="font-display text-lg font-semibold text-white">
              Paystack NGN Checkout
            </h2>
            <p className="mt-1 text-xs text-zinc-400">
              Official download license · G-Best Sound Master
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-zinc-400 hover:bg-white/5 hover:text-white cursor-pointer"
            aria-label="Close checkout"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-5 flex items-center gap-4 border-b border-white/10 pb-5">
          <ArtworkImage
            src={song.artworkUrl}
            alt={song.title}
            titleFallback={song.title}
            className="h-16 w-16 shrink-0 rounded-lg border border-white/10"
          />
          <div className="min-w-0 flex-1">
            <p className="truncate text-base font-semibold text-white">{song.title}</p>
            <p className="mt-0.5 text-xs text-zinc-400">
              {song.artist} · {song.audioFormat.toUpperCase()} Studio Master
            </p>
            <p className="mt-1.5 font-mono text-base font-semibold text-[#D4AF37] tabular-nums">
              {formatNaira(song.priceNgn)} NGN
            </p>
          </div>
        </div>

        {!integrationStatus?.paystackConfigured ? (
          <div className="mt-5 rounded-lg border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-100">
            <div className="flex items-start gap-3">
              <Lock className="mt-0.5 h-4 w-4 shrink-0 text-[#D4AF37]" />
              <div>
                <p className="font-semibold text-white">Paystack API Keys Required</p>
                <p className="mt-1 text-xs leading-relaxed text-zinc-300">
                  Live Nigerian Naira (₦) payments are verified directly with Paystack servers—no simulated
                  checkouts are permitted. Add <code className="font-mono text-[#D4AF37]">PAYSTACK_SECRET_KEY</code> and{' '}
                  <code className="font-mono text-[#D4AF37]">VITE_PAYSTACK_PUBLIC_KEY</code> in Settings → Secrets to
                  process real purchases.
                </p>
              </div>
            </div>
          </div>
        ) : verifiedDone ? (
          <div className="mt-5 space-y-4">
            <div className="rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-4 text-sm text-emerald-100">
              <div className="flex items-start gap-3">
                <CheckCircle2 className="mt-0.5 h-5 w-5 shrink-0 text-emerald-400" />
                <div>
                  <p className="font-semibold text-white">Payment Verified via Paystack</p>
                  <p className="mt-1 text-xs text-zinc-300">
                    Reference <span className="font-mono">{pendingRef}</span> is confirmed. Your high-resolution{' '}
                    {song.audioFormat.toUpperCase()} master download is unlocked.
                  </p>
                </div>
              </div>
            </div>
            <a
              href={`/api/songs/${encodeURIComponent(song.id)}/download?reference=${encodeURIComponent(pendingRef || '')}`}
              className="flex w-full items-center justify-center rounded-lg bg-[#D4AF37] px-4 py-3 text-sm font-semibold text-[#09090B] hover:bg-[#E5C158] transition-colors"
            >
              Download {song.audioFormat.toUpperCase()} File Now
            </a>
          </div>
        ) : pendingRef && authorizationUrl ? (
          <div className="mt-5 space-y-4">
            <p className="text-xs leading-relaxed text-zinc-300">
              Your Paystack transaction has been initialized. Complete payment on Paystack, then click
              &ldquo;Verify Payment&rdquo; below to unlock your download.
            </p>
            <div className="rounded-lg border border-white/10 bg-[#09090B] p-3 text-xs">
              <span className="text-zinc-400">Reference:</span>{' '}
              <span className="font-mono text-white">{pendingRef}</span>
            </div>
            {error ? (
              <div className="flex items-start gap-2 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-200">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
                <span>{error}</span>
              </div>
            ) : null}
            <div className="flex flex-col gap-2.5">
              <a
                href={authorizationUrl}
                target="_top"
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#D4AF37] px-4 py-2.5 text-sm font-semibold text-[#09090B] hover:bg-[#E5C158] transition-colors"
              >
                Continue to Paystack Checkout
                <ExternalLink className="h-4 w-4" />
              </a>
              <button
                type="button"
                onClick={handleVerify}
                disabled={loading}
                className="w-full rounded-lg border border-white/15 bg-[#18181D] px-4 py-2.5 text-sm font-medium text-white hover:border-[#D4AF37] disabled:opacity-50 cursor-pointer"
              >
                {loading ? 'Verifying with Paystack...' : 'Verify Payment & Unlock Download'}
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleInitialize} className="mt-5 space-y-4">
            <div>
              <label htmlFor="checkout-email" className="block text-xs font-medium text-zinc-300">
                Receipt Email Address
              </label>
              <input
                id="checkout-email"
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="listener@example.com"
                className="mt-1.5 w-full rounded-lg border border-white/15 bg-[#09090B] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-[#D4AF37] focus:outline-none"
              />
            </div>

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
              <CreditCard className="h-4 w-4" />
              {loading ? 'Connecting to Paystack...' : `Pay ${formatNaira(song.priceNgn)} with Paystack`}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
