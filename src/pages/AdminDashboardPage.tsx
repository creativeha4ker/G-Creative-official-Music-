import {
  AlertCircle,
  CheckCircle2,
  Eye,
  EyeOff,
  Lock,
  Music2,
  Pencil,
  ShieldAlert,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { ArtworkImage } from '../components/ArtworkImage';
import {
  AUTHORIZED_OWNER_EMAIL,
  deleteSongAdmin,
  fetchAdminAnalytics,
  formatNaira,
  updateSongAdmin,
  uploadSongAdmin,
} from '../lib/api';
import type { AdminAnalytics, AuthUser, Genre, IntegrationStatus, Song } from '../types/music';

interface AdminDashboardPageProps {
  user: AuthUser | null;
  token: string | null;
  songs: Song[];
  integrationStatus: IntegrationStatus | null;
  onRefreshCatalog: () => Promise<void>;
  onGoLogin: () => void;
  onGoLibrary: () => void;
}

const GENRES: Genre[] = [
  'Afrobeats',
  'Afro-Soul',
  'Amapiano',
  'Highlife',
  'Afro-Gospel',
  'Afro-Fusion',
];

export function AdminDashboardPage({
  user,
  token,
  songs,
  integrationStatus,
  onRefreshCatalog,
  onGoLogin,
  onGoLibrary,
}: AdminDashboardPageProps) {
  const isAuthorizedOwner =
    Boolean(user) &&
    Boolean(token) &&
    user?.role === 'owner' &&
    user.email.toLowerCase() === AUTHORIZED_OWNER_EMAIL;

  const [analytics, setAnalytics] = useState<AdminAnalytics | null>(null);
  const [loadingAnalytics, setLoadingAnalytics] = useState(false);

  // Upload form state
  const [title, setTitle] = useState('');
  const [artist, setArtist] = useState('G-Creative');
  const [genre, setGenre] = useState<Genre>('Afrobeats');
  const [releaseDate, setReleaseDate] = useState(new Date().toISOString().slice(0, 10));
  const [bpm, setBpm] = useState('108');
  const [musicalKey, setMusicalKey] = useState('G Major');
  const [description, setDescription] = useState('');
  const [isFree, setIsFree] = useState(true);
  const [priceNgn, setPriceNgn] = useState('1500');
  const [published, setPublished] = useState(true);
  const [audioFile, setAudioFile] = useState<File | null>(null);
  const [artworkFile, setArtworkFile] = useState<File | null>(null);

  const [uploading, setUploading] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [formSuccess, setFormSuccess] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [busySongId, setBusySongId] = useState<string | null>(null);

  // Edit song modal state
  const [editingSong, setEditingSong] = useState<Song | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editArtist, setEditArtist] = useState('');
  const [editGenre, setEditGenre] = useState<Genre>('Afrobeats');
  const [editReleaseDate, setEditReleaseDate] = useState('');
  const [editBpm, setEditBpm] = useState('108');
  const [editKey, setEditKey] = useState('G Major');
  const [editDescription, setEditDescription] = useState('');
  const [editIsFree, setEditIsFree] = useState(true);
  const [editPriceNgn, setEditPriceNgn] = useState('1500');
  const [editPublished, setEditPublished] = useState(true);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState<string | null>(null);

  const loadAnalytics = async () => {
    if (!token || !isAuthorizedOwner) return;
    setLoadingAnalytics(true);
    try {
      const data = await fetchAdminAnalytics(token);
      setAnalytics(data);
    } catch {
      // ignore transient error
    } finally {
      setLoadingAnalytics(false);
    }
  };

  useEffect(() => {
    if (isAuthorizedOwner) {
      void loadAnalytics();
    }
  }, [isAuthorizedOwner, token, songs.length]);

  const openEditModal = (song: Song) => {
    setEditingSong(song);
    setEditTitle(song.title);
    setEditArtist(song.artist);
    setEditGenre(song.genre);
    setEditReleaseDate(song.releaseDate);
    setEditBpm(String(song.bpm));
    setEditKey(song.musicalKey);
    setEditDescription(song.description);
    setEditIsFree(song.isFree);
    setEditPriceNgn(song.priceNgn > 0 ? String(song.priceNgn) : '1500');
    setEditPublished(song.published);
    setEditError(null);
  };

  if (!isAuthorizedOwner || !token) {
    return (
      <div className="mx-auto max-w-xl px-4 py-16 text-center">
        <div className="rounded-2xl border border-red-500/25 bg-[#121216] p-8">
          <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-red-500/10 text-red-400">
            <ShieldAlert className="h-6 w-6" />
          </div>
          <h1 className="mt-4 font-display text-2xl font-bold text-white">
            Owner Authorization Required
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-zinc-400">
            Only <span className="text-white">{AUTHORIZED_OWNER_EMAIL}</span> verified in{' '}
            <span className="font-mono text-zinc-200">public.admin_users</span> is authorized to upload,
            edit, publish, or delete music.
          </p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={onGoLogin}
              className="rounded-lg bg-[#D4AF37] px-5 py-2.5 text-sm font-semibold text-[#09090B] hover:bg-[#E5C158] cursor-pointer"
            >
              Go to Owner Admin Login
            </button>
            <button
              type="button"
              onClick={onGoLibrary}
              className="rounded-lg border border-white/15 px-5 py-2.5 text-sm font-medium text-white hover:border-[#D4AF37] cursor-pointer"
            >
              Return to Library
            </button>
          </div>
        </div>
      </div>
    );
  }

  const handleUpload = async (e: React.FormEvent) => {
    e.preventDefault();
    setFormError(null);
    setFormSuccess(null);

    if (!audioFile) {
      setFormError('Please select an MP3 or WAV audio file.');
      return;
    }

    const formData = new FormData();
    formData.append('title', title.trim());
    formData.append('artist', artist.trim() || 'G-Creative');
    formData.append('genre', genre);
    formData.append('releaseDate', releaseDate);
    formData.append('bpm', bpm);
    formData.append('musicalKey', musicalKey.trim() || 'G Major');
    formData.append('description', description.trim());
    formData.append('isFree', String(isFree));
    formData.append('priceNgn', isFree ? '0' : priceNgn);
    formData.append('published', String(published));
    formData.append('audioFile', audioFile);
    if (artworkFile) {
      formData.append('artworkFile', artworkFile);
    }

    setUploading(true);
    try {
      const created = await uploadSongAdmin(token, formData);
      setFormSuccess(
        `"${created.title}" uploaded (${created.audioFormat.toUpperCase()}) to G-Best Sound catalog.`
      );
      setTitle('');
      setDescription('');
      setAudioFile(null);
      setArtworkFile(null);
      await onRefreshCatalog();
      await loadAnalytics();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const handleSaveEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingSong) return;
    setEditError(null);
    setSavingEdit(true);
    try {
      await updateSongAdmin(token, editingSong.id, {
        title: editTitle.trim(),
        artist: editArtist.trim() || 'G-Creative',
        genre: editGenre,
        releaseDate: editReleaseDate,
        bpm: Number(editBpm) || 108,
        musicalKey: editKey.trim() || 'G Major',
        description: editDescription.trim(),
        isFree: editIsFree,
        priceNgn: editIsFree ? 0 : Math.max(100, Math.round(Number(editPriceNgn) || 1500)),
        published: editPublished,
      });
      setEditingSong(null);
      await onRefreshCatalog();
      await loadAnalytics();
    } catch (err) {
      setEditError(err instanceof Error ? err.message : 'Unable to save track changes.');
    } finally {
      setSavingEdit(false);
    }
  };

  const handleTogglePublish = async (song: Song) => {
    setBusySongId(song.id);
    try {
      await updateSongAdmin(token, song.id, { published: !song.published });
      await onRefreshCatalog();
      await loadAnalytics();
    } finally {
      setBusySongId(null);
    }
  };

  const handleTogglePricing = async (song: Song) => {
    setBusySongId(song.id);
    try {
      if (song.isFree) {
        await updateSongAdmin(token, song.id, { isFree: false, priceNgn: 1500 });
      } else {
        await updateSongAdmin(token, song.id, { isFree: true, priceNgn: 0 });
      }
      await onRefreshCatalog();
    } finally {
      setBusySongId(null);
    }
  };

  const handleDelete = async (songId: string) => {
    setBusySongId(songId);
    try {
      await deleteSongAdmin(token, songId);
      setConfirmDeleteId(null);
      await onRefreshCatalog();
      await loadAnalytics();
    } finally {
      setBusySongId(null);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 space-y-10">
      {/* Admin Header */}
      <div className="flex flex-col gap-3 border-b border-white/10 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <p className="text-xs font-medium text-[#D4AF37]">
            G-Best Sound Studio Console · {user.email}
          </p>
          <h1 className="mt-1.5 font-display text-3xl font-bold tracking-tight text-white">
            Owner Admin Dashboard
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Upload MP3/WAV masters, edit metadata, publish or delete tracks, and monitor NGN revenue.
          </p>
        </div>

        <div className="text-xs text-zinc-400">
          Database:{' '}
          <span className="font-mono text-white">
            {integrationStatus?.supabaseConfigured ? 'Supabase Connected' : 'Local Preview Store'}
          </span>{' '}
          · Paystack:{' '}
          <span className="font-mono text-white">
            {integrationStatus?.paystackConfigured ? 'Live NGN Ready' : 'Awaiting Secret Keys'}
          </span>
        </div>
      </div>

      {/* 4-Column KPI Metrics Strip */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-xl border border-white/10 bg-[#121216] p-5">
          <p className="text-xs text-zinc-400">Verified Revenue (NGN)</p>
          <p className="mt-2 font-mono text-2xl font-bold text-[#D4AF37] tabular-nums">
            {loadingAnalytics && !analytics ? '...' : formatNaira(analytics?.totalRevenueNgn ?? 0)}
          </p>
          <p className="mt-1 text-xs text-zinc-500">
            {analytics?.verifiedPurchasesCount ?? 0} verified Paystack orders
          </p>
        </div>

        <div className="rounded-xl border border-white/10 bg-[#121216] p-5">
          <p className="text-xs text-zinc-400">Total Downloads</p>
          <p className="mt-2 font-mono text-2xl font-bold text-white tabular-nums">
            {(analytics?.totalDownloads ?? songs.reduce((a, b) => a + b.downloadCount, 0)).toLocaleString()}
          </p>
          <p className="mt-1 text-xs text-zinc-500">Free &amp; licensed masters</p>
        </div>

        <div className="rounded-xl border border-white/10 bg-[#121216] p-5">
          <p className="text-xs text-zinc-400">Total Streams</p>
          <p className="mt-2 font-mono text-2xl font-bold text-white tabular-nums">
            {(analytics?.totalStreams ?? songs.reduce((a, b) => a + b.playCount, 0)).toLocaleString()}
          </p>
          <p className="mt-1 text-xs text-zinc-500">Across public catalog</p>
        </div>

        <div className="rounded-xl border border-white/10 bg-[#121216] p-5">
          <p className="text-xs text-zinc-400">Catalog Tracks</p>
          <p className="mt-2 font-mono text-2xl font-bold text-white tabular-nums">
            {songs.filter((s) => s.published).length} / {songs.length}
          </p>
          <p className="mt-1 text-xs text-zinc-500">Published / Total uploaded</p>
        </div>
      </div>

      {/* Upload Form + Catalog Management */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        <form
          onSubmit={handleUpload}
          className="rounded-2xl border border-white/10 bg-[#121216] p-6 space-y-5 lg:col-span-5"
        >
          <div className="flex items-center gap-2 border-b border-white/10 pb-4">
            <Upload className="h-5 w-5 text-[#D4AF37]" />
            <h2 className="font-display text-lg font-semibold text-white">
              Upload New Release
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label htmlFor="up-title" className="block text-xs font-medium text-zinc-300">
                Song Title *
              </label>
              <input
                id="up-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Eko Crown"
                className="mt-1.5 w-full rounded-lg border border-white/15 bg-[#09090B] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-[#D4AF37] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="up-artist" className="block text-xs font-medium text-zinc-300">
                Artist
              </label>
              <input
                id="up-artist"
                type="text"
                value={artist}
                onChange={(e) => setArtist(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-white/15 bg-[#09090B] px-3.5 py-2.5 text-sm text-white focus:border-[#D4AF37] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="up-genre" className="block text-xs font-medium text-zinc-300">
                Genre *
              </label>
              <select
                id="up-genre"
                value={genre}
                onChange={(e) => setGenre(e.target.value as Genre)}
                className="mt-1.5 w-full rounded-lg border border-white/15 bg-[#09090B] px-3.5 py-2.5 text-sm text-white focus:border-[#D4AF37] focus:outline-none"
              >
                {GENRES.map((g) => (
                  <option key={g} value={g}>
                    {g}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="up-date" className="block text-xs font-medium text-zinc-300">
                Release Date
              </label>
              <input
                id="up-date"
                type="date"
                value={releaseDate}
                onChange={(e) => setReleaseDate(e.target.value)}
                className="mt-1.5 w-full rounded-lg border border-white/15 bg-[#09090B] px-3.5 py-2.5 text-sm text-white focus:border-[#D4AF37] focus:outline-none"
              />
            </div>

            <div>
              <label htmlFor="up-bpm" className="block text-xs font-medium text-zinc-300">
                BPM / Key
              </label>
              <div className="mt-1.5 grid grid-cols-2 gap-2">
                <input
                  id="up-bpm"
                  type="number"
                  min={50}
                  max={220}
                  value={bpm}
                  onChange={(e) => setBpm(e.target.value)}
                  placeholder="108"
                  className="w-full rounded-lg border border-white/15 bg-[#09090B] px-3 py-2.5 text-sm text-white focus:border-[#D4AF37] focus:outline-none"
                />
                <input
                  type="text"
                  value={musicalKey}
                  onChange={(e) => setMusicalKey(e.target.value)}
                  placeholder="G Major"
                  aria-label="Musical Key"
                  className="w-full rounded-lg border border-white/15 bg-[#09090B] px-3 py-2.5 text-sm text-white focus:border-[#D4AF37] focus:outline-none"
                />
              </div>
            </div>
          </div>

          <div>
            <label htmlFor="up-desc" className="block text-xs font-medium text-zinc-300">
              Description
            </label>
            <textarea
              id="up-desc"
              rows={3}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              placeholder="Production notes, featured instruments, or licensing details..."
              className="mt-1.5 w-full rounded-lg border border-white/15 bg-[#09090B] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-[#D4AF37] focus:outline-none"
            />
          </div>

          {/* Audio & Artwork Files */}
          <div className="space-y-3 border-t border-white/10 pt-4">
            <div>
              <label htmlFor="up-audio" className="block text-xs font-medium text-zinc-300">
                Audio Master File (MP3 or WAV) *
              </label>
              <input
                id="up-audio"
                type="file"
                accept=".mp3,.wav,audio/mpeg,audio/wav"
                onChange={(e) => setAudioFile(e.target.files?.[0] ?? null)}
                className="mt-1.5 block w-full text-xs text-zinc-300 file:mr-3 file:rounded-lg file:border-0 file:bg-[#18181D] file:px-3 file:py-2 file:text-xs file:font-semibold file:text-[#D4AF37] hover:file:bg-[#222228] cursor-pointer"
              />
              {audioFile ? (
                <p className="mt-1 text-xs text-zinc-400">
                  Selected: <span className="font-mono text-white">{audioFile.name}</span>
                </p>
              ) : null}
            </div>

            <div>
              <label htmlFor="up-art" className="block text-xs font-medium text-zinc-300">
                Album Artwork (JPG, PNG, WEBP)
              </label>
              <input
                id="up-art"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                onChange={(e) => setArtworkFile(e.target.files?.[0] ?? null)}
                className="mt-1.5 block w-full text-xs text-zinc-300 file:mr-3 file:rounded-lg file:border-0 file:bg-[#18181D] file:px-3 file:py-2 file:text-xs file:font-semibold file:text-[#D4AF37] hover:file:bg-[#222228] cursor-pointer"
              />
            </div>
          </div>

          {/* Free or Paid Pricing */}
          <div className="space-y-3 border-t border-white/10 pt-4">
            <div className="flex items-center gap-4">
              <label className="inline-flex items-center gap-2 text-xs text-white cursor-pointer">
                <input
                  type="radio"
                  name="pricingMode"
                  checked={isFree}
                  onChange={() => setIsFree(true)}
                  className="accent-[#D4AF37]"
                />
                Free Download
              </label>
              <label className="inline-flex items-center gap-2 text-xs text-white cursor-pointer">
                <input
                  type="radio"
                  name="pricingMode"
                  checked={!isFree}
                  onChange={() => setIsFree(false)}
                  className="accent-[#D4AF37]"
                />
                Paid Download (₦ NGN)
              </label>
            </div>

            {!isFree ? (
              <div>
                <label htmlFor="up-price" className="block text-xs font-medium text-zinc-300">
                  Price in Nigerian Naira (₦)
                </label>
                <input
                  id="up-price"
                  type="number"
                  min={100}
                  step={50}
                  required
                  value={priceNgn}
                  onChange={(e) => setPriceNgn(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-white/15 bg-[#09090B] px-3.5 py-2.5 font-mono text-sm text-white focus:border-[#D4AF37] focus:outline-none"
                />
              </div>
            ) : null}

            <label className="inline-flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={published}
                onChange={(e) => setPublished(e.target.checked)}
                className="accent-[#D4AF37]"
              />
              Publish immediately to public Music Library
            </label>
          </div>

          {formError ? (
            <div className="flex items-start gap-2 rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-200">
              <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-400" />
              <span>{formError}</span>
            </div>
          ) : null}

          {formSuccess ? (
            <div className="flex items-start gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-200">
              <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-400" />
              <span>{formSuccess}</span>
            </div>
          ) : null}

          <button
            type="submit"
            disabled={uploading}
            className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#D4AF37] px-4 py-3 text-sm font-semibold text-[#09090B] hover:bg-[#E5C158] disabled:opacity-50 transition-colors cursor-pointer"
          >
            <Music2 className="h-4 w-4" />
            {uploading ? 'Uploading Master...' : 'Upload & Save Track'}
          </button>
        </form>

        {/* Catalog Table & Recent Sales */}
        <div className="space-y-8 lg:col-span-7">
          <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#121216]">
            <div className="border-b border-white/10 px-6 py-4">
              <h2 className="font-display text-lg font-semibold text-white">
                Manage Studio Catalog
              </h2>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="border-b border-white/10 bg-[#09090B] text-zinc-400">
                  <tr>
                    <th className="px-4 py-3 font-medium">Track</th>
                    <th className="px-4 py-3 font-medium">Pricing</th>
                    <th className="px-4 py-3 text-right font-medium">Streams</th>
                    <th className="px-4 py-3 text-right font-medium">Downloads</th>
                    <th className="px-4 py-3 font-medium">Status</th>
                    <th className="px-4 py-3 text-right font-medium">Actions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-white/10">
                  {songs.map((song) => {
                    const isBusy = busySongId === song.id;
                    return (
                      <tr key={song.id} className="hover:bg-white/[0.02]">
                        <td className="px-4 py-3">
                          <div className="flex items-center gap-3">
                            <ArtworkImage
                              src={song.artworkUrl}
                              alt={song.title}
                              titleFallback={song.title}
                              className="h-10 w-10 shrink-0 rounded border border-white/10"
                            />
                            <div className="min-w-0">
                              <p className="truncate font-semibold text-white max-w-[160px]">
                                {song.title}
                              </p>
                              <p className="text-zinc-400">
                                {song.genre} · {song.audioFormat.toUpperCase()}
                              </p>
                            </div>
                          </div>
                        </td>

                        <td className="px-4 py-3">
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleTogglePricing(song)}
                            className="font-mono text-[#D4AF37] hover:underline cursor-pointer tabular-nums"
                            title="Toggle Free / Paid (₦1,500)"
                          >
                            {song.isFree ? 'Free' : formatNaira(song.priceNgn)}
                          </button>
                        </td>

                        <td className="px-4 py-3 text-right font-mono text-zinc-300 tabular-nums">
                          {song.playCount.toLocaleString()}
                        </td>

                        <td className="px-4 py-3 text-right font-mono text-zinc-300 tabular-nums">
                          {song.downloadCount.toLocaleString()}
                        </td>

                        <td className="px-4 py-3">
                          <span
                            className={`text-xs font-medium ${
                              song.published ? 'text-emerald-400' : 'text-amber-400'
                            }`}
                          >
                            {song.published ? 'Published' : 'Draft'}
                          </span>
                        </td>

                        <td className="px-4 py-3 text-right">
                          <div className="inline-flex items-center gap-1.5">
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => openEditModal(song)}
                              className="rounded-md border border-white/15 p-1.5 text-zinc-200 hover:border-[#D4AF37] hover:text-[#D4AF37] cursor-pointer"
                              aria-label={`Edit ${song.title}`}
                            >
                              <Pencil className="h-3.5 w-3.5" />
                            </button>

                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleTogglePublish(song)}
                              className="rounded-md border border-white/15 px-2 py-1.5 text-zinc-200 hover:border-[#D4AF37] hover:text-[#D4AF37] cursor-pointer"
                              aria-label={song.published ? `Unpublish ${song.title}` : `Publish ${song.title}`}
                            >
                              {song.published ? (
                                <EyeOff className="h-3.5 w-3.5" />
                              ) : (
                                <Eye className="h-3.5 w-3.5" />
                              )}
                            </button>

                            {confirmDeleteId === song.id ? (
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() => handleDelete(song.id)}
                                  className="rounded-md bg-red-600 px-2.5 py-1.5 font-medium text-white hover:bg-red-500 cursor-pointer"
                                >
                                  Confirm
                                </button>
                                <button
                                  type="button"
                                  onClick={() => setConfirmDeleteId(null)}
                                  className="rounded-md border border-white/15 px-2 py-1.5 text-zinc-300 hover:text-white cursor-pointer"
                                >
                                  Cancel
                                </button>
                              </div>
                            ) : (
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => setConfirmDeleteId(song.id)}
                                className="rounded-md border border-white/15 p-1.5 text-zinc-400 hover:border-red-500/50 hover:text-red-400 cursor-pointer"
                                aria-label={`Delete ${song.title}`}
                              >
                                <Trash2 className="h-3.5 w-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Paystack Sales Ledger */}
          <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#121216]">
            <div className="flex items-center justify-between border-b border-white/10 px-6 py-4">
              <h2 className="font-display text-lg font-semibold text-white">
                Paystack Revenue Ledger (NGN)
              </h2>
              <span className="inline-flex items-center gap-1.5 text-xs text-zinc-400">
                <Lock className="h-3.5 w-3.5 text-[#D4AF37]" />
                Server-Verified Only
              </span>
            </div>

            {!analytics || analytics.recentPurchases.length === 0 ? (
              <div className="p-6 text-sm text-zinc-400">
                No verified Paystack NGN transactions yet. Once Paystack keys are configured and a
                listener completes a paid track checkout, verified orders appear here.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="border-b border-white/10 bg-[#09090B] text-zinc-400">
                    <tr>
                      <th className="px-4 py-3 font-medium">Reference</th>
                      <th className="px-4 py-3 font-medium">Track</th>
                      <th className="px-4 py-3 font-medium">Buyer</th>
                      <th className="px-4 py-3 text-right font-medium">Amount</th>
                      <th className="px-4 py-3 font-medium">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-white/10">
                    {analytics.recentPurchases.map((pur) => (
                      <tr key={pur.id}>
                        <td className="px-4 py-3 font-mono text-zinc-300">{pur.reference}</td>
                        <td className="px-4 py-3 text-white">{pur.songTitle}</td>
                        <td className="px-4 py-3 text-zinc-400">{pur.buyerEmail}</td>
                        <td className="px-4 py-3 text-right font-mono text-[#D4AF37] tabular-nums">
                          {formatNaira(pur.amountNgn)}
                        </td>
                        <td className="px-4 py-3 capitalize text-zinc-300">{pur.status}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Edit Track Modal */}
      {editingSong ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          role="dialog"
          aria-modal="true"
          aria-labelledby="edit-song-title"
        >
          <div className="w-full max-w-lg rounded-2xl border border-white/15 bg-[#121216] p-6 shadow-2xl">
            <div className="flex items-start justify-between border-b border-white/10 pb-4">
              <div>
                <h2 id="edit-song-title" className="font-display text-lg font-semibold text-white">
                  Edit Track Metadata
                </h2>
                <p className="mt-0.5 text-xs text-zinc-400">
                  {editingSong.title} · {editingSong.audioFormat.toUpperCase()}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingSong(null)}
                className="rounded-lg p-2 text-zinc-400 hover:bg-white/5 hover:text-white cursor-pointer"
                aria-label="Close edit modal"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="mt-5 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="sm:col-span-2">
                  <label htmlFor="ed-title" className="block text-xs font-medium text-zinc-300">
                    Song Title
                  </label>
                  <input
                    id="ed-title"
                    type="text"
                    required
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-white/15 bg-[#09090B] px-3.5 py-2 text-sm text-white focus:border-[#D4AF37] focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="ed-artist" className="block text-xs font-medium text-zinc-300">
                    Artist
                  </label>
                  <input
                    id="ed-artist"
                    type="text"
                    value={editArtist}
                    onChange={(e) => setEditArtist(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-white/15 bg-[#09090B] px-3.5 py-2 text-sm text-white focus:border-[#D4AF37] focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="ed-genre" className="block text-xs font-medium text-zinc-300">
                    Genre
                  </label>
                  <select
                    id="ed-genre"
                    value={editGenre}
                    onChange={(e) => setEditGenre(e.target.value as Genre)}
                    className="mt-1.5 w-full rounded-lg border border-white/15 bg-[#09090B] px-3.5 py-2 text-sm text-white focus:border-[#D4AF37] focus:outline-none"
                  >
                    {GENRES.map((g) => (
                      <option key={g} value={g}>
                        {g}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="ed-date" className="block text-xs font-medium text-zinc-300">
                    Release Date
                  </label>
                  <input
                    id="ed-date"
                    type="date"
                    value={editReleaseDate}
                    onChange={(e) => setEditReleaseDate(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-white/15 bg-[#09090B] px-3.5 py-2 text-sm text-white focus:border-[#D4AF37] focus:outline-none"
                  />
                </div>

                <div>
                  <label htmlFor="ed-bpm" className="block text-xs font-medium text-zinc-300">
                    BPM / Key
                  </label>
                  <div className="mt-1.5 grid grid-cols-2 gap-2">
                    <input
                      id="ed-bpm"
                      type="number"
                      min={50}
                      max={220}
                      value={editBpm}
                      onChange={(e) => setEditBpm(e.target.value)}
                      className="w-full rounded-lg border border-white/15 bg-[#09090B] px-3 py-2 text-sm text-white focus:border-[#D4AF37] focus:outline-none"
                    />
                    <input
                      type="text"
                      value={editKey}
                      onChange={(e) => setEditKey(e.target.value)}
                      aria-label="Musical Key"
                      className="w-full rounded-lg border border-white/15 bg-[#09090B] px-3 py-2 text-sm text-white focus:border-[#D4AF37] focus:outline-none"
                    />
                  </div>
                </div>
              </div>

              <div>
                <label htmlFor="ed-desc" className="block text-xs font-medium text-zinc-300">
                  Description
                </label>
                <textarea
                  id="ed-desc"
                  rows={3}
                  value={editDescription}
                  onChange={(e) => setEditDescription(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-white/15 bg-[#09090B] px-3.5 py-2 text-sm text-white focus:border-[#D4AF37] focus:outline-none"
                />
              </div>

              <div className="flex flex-wrap items-center gap-5 border-t border-white/10 pt-4">
                <label className="inline-flex items-center gap-2 text-xs text-white cursor-pointer">
                  <input
                    type="radio"
                    name="editPricing"
                    checked={editIsFree}
                    onChange={() => setEditIsFree(true)}
                    className="accent-[#D4AF37]"
                  />
                  Free Download
                </label>
                <label className="inline-flex items-center gap-2 text-xs text-white cursor-pointer">
                  <input
                    type="radio"
                    name="editPricing"
                    checked={!editIsFree}
                    onChange={() => setEditIsFree(false)}
                    className="accent-[#D4AF37]"
                  />
                  Paid (₦ NGN)
                </label>
                <label className="inline-flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={editPublished}
                    onChange={(e) => setEditPublished(e.target.checked)}
                    className="accent-[#D4AF37]"
                  />
                  Published
                </label>
              </div>

              {!editIsFree ? (
                <div>
                  <label htmlFor="ed-price" className="block text-xs font-medium text-zinc-300">
                    Price (₦ NGN)
                  </label>
                  <input
                    id="ed-price"
                    type="number"
                    min={100}
                    step={50}
                    required
                    value={editPriceNgn}
                    onChange={(e) => setEditPriceNgn(e.target.value)}
                    className="mt-1.5 w-full rounded-lg border border-white/15 bg-[#09090B] px-3.5 py-2 font-mono text-sm text-white focus:border-[#D4AF37] focus:outline-none"
                  />
                </div>
              ) : null}

              {editError ? (
                <div className="rounded-lg border border-red-500/30 bg-red-500/10 p-3 text-xs text-red-200">
                  {editError}
                </div>
              ) : null}

              <div className="flex items-center justify-end gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingSong(null)}
                  className="rounded-lg border border-white/15 px-4 py-2 text-xs font-medium text-zinc-300 hover:text-white cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingEdit}
                  className="rounded-lg bg-[#D4AF37] px-5 py-2 text-xs font-semibold text-[#09090B] hover:bg-[#E5C158] disabled:opacity-50 cursor-pointer"
                >
                  {savingEdit ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}
