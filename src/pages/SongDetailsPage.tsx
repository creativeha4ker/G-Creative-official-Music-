import { ArrowLeft, CheckCircle2, Download, ListPlus, Pause, Play } from 'lucide-react';
import { ArtworkImage } from '../components/ArtworkImage';
import { formatDuration, formatNaira } from '../lib/api';
import type { Song } from '../types/music';

interface SongDetailsPageProps {
  song: Song;
  allSongs: Song[];
  currentSongId: string | null;
  isPlaying: boolean;
  purchasedRef?: string;
  onBack: () => void;
  onPlaySong: (song: Song, queue?: Song[]) => void;
  onViewSong: (song: Song) => void;
  onDownloadOrBuy: (song: Song) => void;
  onAddToPlaylist: (song: Song) => void;
}

export function SongDetailsPage({
  song,
  allSongs,
  currentSongId,
  isPlaying,
  purchasedRef,
  onBack,
  onPlaySong,
  onViewSong,
  onDownloadOrBuy,
  onAddToPlaylist,
}: SongDetailsPageProps) {
  const isThisPlaying = currentSongId === song.id && isPlaying;
  const related = allSongs.filter((s) => s.id !== song.id).slice(0, 3);

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 space-y-12">
      <button
        type="button"
        onClick={onBack}
        className="inline-flex items-center gap-2 text-sm font-medium text-zinc-300 hover:text-[#D4AF37] transition-colors cursor-pointer"
      >
        <ArrowLeft className="h-4 w-4" />
        Back to Music Library
      </button>

      {/* Contiguous Product & Audio Module */}
      <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-start">
        <div className="lg:col-span-5">
          <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#121216]">
            <ArtworkImage
              src={song.artworkUrl}
              alt={`${song.title} album cover`}
              titleFallback={song.title}
              className="aspect-square w-full"
            />
          </div>
        </div>

        <div className="lg:col-span-7 space-y-6">
          <div>
            <p className="text-xs font-medium text-[#D4AF37]">
              {song.genre} · {song.studio} · Released {song.releaseDate}
            </p>
            <h1 className="mt-2 font-display text-3xl font-bold tracking-tight text-white sm:text-4xl">
              {song.title}
            </h1>
            <p className="mt-1.5 text-base text-zinc-300">
              {song.artist} · Produced by {song.producer}
            </p>
          </div>

          <p className="max-w-2xl text-sm leading-relaxed text-zinc-300">
            {song.description || 'Official studio master produced at G-Best Sound.'}
          </p>

          {/* Price & Primary Actions */}
          <div className="rounded-xl border border-white/10 bg-[#121216] p-6 space-y-5">
            <div className="flex flex-wrap items-baseline justify-between gap-4 border-b border-white/10 pb-4">
              <div>
                <p className="text-xs text-zinc-400">Digital Master Edition</p>
                <p className="mt-1 font-mono text-2xl font-bold text-[#D4AF37] tabular-nums">
                  {song.isFree ? 'Free Download' : `${formatNaira(song.priceNgn)} NGN`}
                </p>
              </div>
              <p className="text-xs text-zinc-400">
                Format: <span className="font-mono text-white">{song.audioFormat.toUpperCase()}</span>
              </p>
            </div>

            {purchasedRef ? (
              <div className="flex items-center gap-2 rounded-lg border border-emerald-500/30 bg-emerald-500/10 p-3 text-xs text-emerald-200">
                <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-400" />
                <span>
                  Purchase verified (<span className="font-mono">{purchasedRef}</span>). Download unlocked.
                </span>
              </div>
            ) : null}

            <div className="flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => onPlaySong(song, allSongs)}
                className="inline-flex items-center gap-2 rounded-lg bg-[#D4AF37] px-5 py-3 text-sm font-semibold text-[#09090B] hover:bg-[#E5C158] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                {isThisPlaying ? <Pause className="h-4 w-4 fill-current" /> : <Play className="h-4 w-4 fill-current" />}
                {isThisPlaying ? 'Pause Stream' : 'Stream Track'}
              </button>

              <button
                type="button"
                onClick={() => onDownloadOrBuy(song)}
                className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-[#18181D] px-5 py-3 text-sm font-medium text-white hover:border-[#D4AF37] hover:text-[#D4AF37] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <Download className="h-4 w-4" />
                {song.isFree
                  ? `Download Free ${song.audioFormat.toUpperCase()}`
                  : purchasedRef
                    ? `Download Purchased ${song.audioFormat.toUpperCase()}`
                    : `Buy with Paystack (${formatNaira(song.priceNgn)})`}
              </button>

              <button
                type="button"
                onClick={() => onAddToPlaylist(song)}
                className="inline-flex items-center gap-2 rounded-lg border border-white/10 px-4 py-3 text-sm font-medium text-zinc-300 hover:border-[#D4AF37] hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                <ListPlus className="h-4 w-4" />
                Add to Playlist
              </button>
            </div>
          </div>

          {/* Technical Metadata Table */}
          <div className="overflow-hidden rounded-xl border border-white/10 bg-[#121216]">
            <div className="grid grid-cols-2 divide-x divide-y divide-white/10 sm:grid-cols-4 sm:divide-y-0">
              <div className="p-4">
                <p className="text-xs text-zinc-400">Duration</p>
                <p className="mt-1 font-mono text-sm font-semibold text-white tabular-nums">
                  {formatDuration(song.durationSeconds)}
                </p>
              </div>
              <div className="p-4">
                <p className="text-xs text-zinc-400">Tempo / Key</p>
                <p className="mt-1 font-mono text-sm font-semibold text-white tabular-nums">
                  {song.bpm} BPM · {song.musicalKey}
                </p>
              </div>
              <div className="p-4">
                <p className="text-xs text-zinc-400">Streams</p>
                <p className="mt-1 font-mono text-sm font-semibold text-white tabular-nums">
                  {song.playCount.toLocaleString()}
                </p>
              </div>
              <div className="p-4">
                <p className="text-xs text-zinc-400">Downloads</p>
                <p className="mt-1 font-mono text-sm font-semibold text-white tabular-nums">
                  {song.downloadCount.toLocaleString()}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* More from G-Best Sound */}
      {related.length > 0 ? (
        <section className="border-t border-white/10 pt-10">
          <h2 className="font-display text-xl font-semibold text-white">
            More from G-Best Sound
          </h2>
          <div className="mt-5 grid grid-cols-1 gap-5 sm:grid-cols-3">
            {related.map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => onViewSong(item)}
                className="flex items-center gap-4 rounded-xl border border-white/10 bg-[#121216] p-3 text-left hover:border-[#D4AF37]/50 transition-colors cursor-pointer"
              >
                <ArtworkImage
                  src={item.artworkUrl}
                  alt={item.title}
                  titleFallback={item.title}
                  className="h-16 w-16 shrink-0 rounded-lg border border-white/10"
                />
                <div className="min-w-0">
                  <p className="truncate font-display text-sm font-semibold text-white">
                    {item.title}
                  </p>
                  <p className="mt-0.5 text-xs text-zinc-400">
                    {item.genre} · {item.isFree ? 'Free' : formatNaira(item.priceNgn)}
                  </p>
                </div>
              </button>
            ))}
          </div>
        </section>
      ) : null}
    </div>
  );
}
