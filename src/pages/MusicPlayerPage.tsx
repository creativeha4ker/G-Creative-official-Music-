import {
  Download,
  ListPlus,
  Pause,
  Play,
  Repeat,
  Shuffle,
  SkipBack,
  SkipForward,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { ArtworkImage } from '../components/ArtworkImage';
import { formatDuration, formatNaira } from '../lib/api';
import type { Song } from '../types/music';

interface MusicPlayerPageProps {
  song: Song | null;
  queue: Song[];
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  volume: number;
  muted: boolean;
  shuffle: boolean;
  repeat: boolean;
  onTogglePlay: () => void;
  onNext: () => void;
  onPrevious: () => void;
  onSeek: (time: number) => void;
  onVolumeChange: (vol: number) => void;
  onToggleMute: () => void;
  onToggleShuffle: () => void;
  onToggleRepeat: () => void;
  onSelectTrack: (song: Song) => void;
  onDownloadOrBuy: (song: Song) => void;
  onAddToPlaylist: (song: Song) => void;
  onGoLibrary: () => void;
}

export function MusicPlayerPage({
  song,
  queue,
  isPlaying,
  currentTime,
  duration,
  volume,
  muted,
  shuffle,
  repeat,
  onTogglePlay,
  onNext,
  onPrevious,
  onSeek,
  onVolumeChange,
  onToggleMute,
  onToggleShuffle,
  onToggleRepeat,
  onSelectTrack,
  onDownloadOrBuy,
  onAddToPlaylist,
  onGoLibrary,
}: MusicPlayerPageProps) {
  if (!song) {
    return (
      <div className="mx-auto max-w-3xl px-4 py-20 text-center">
        <h1 className="font-display text-3xl font-bold text-white">Studio Music Player</h1>
        <p className="mt-2 text-sm text-zinc-400">
          Select any track from the G-Creative catalog to start streaming in high-clarity audio.
        </p>
        <button
          type="button"
          onClick={onGoLibrary}
          className="mt-6 rounded-lg bg-[#D4AF37] px-5 py-2.5 text-sm font-semibold text-[#09090B] hover:bg-[#E5C158] cursor-pointer"
        >
          Browse Music Library
        </button>
      </div>
    );
  }

  const safeDuration = duration > 0 ? duration : song.durationSeconds;

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Main Console Player */}
        <div className="rounded-2xl border border-white/10 bg-[#121216] p-6 sm:p-10 lg:col-span-7">
          <div className="flex flex-col items-center text-center">
            <div className="w-full max-w-sm overflow-hidden rounded-2xl border border-white/10 bg-[#09090B] shadow-2xl">
              <ArtworkImage
                src={song.artworkUrl}
                alt={`${song.title} album artwork`}
                titleFallback={song.title}
                className="aspect-square w-full"
              />
            </div>

            <div className="mt-7 w-full max-w-lg">
              <p className="text-xs font-medium text-[#D4AF37]">
                {song.genre} · {song.bpm} BPM · {song.musicalKey} · {song.audioFormat.toUpperCase()}
              </p>
              <h1 className="mt-2 font-display text-2xl font-bold text-white sm:text-3xl">
                {song.title}
              </h1>
              <p className="mt-1 text-sm text-zinc-400">
                {song.artist} · Produced at {song.studio}
              </p>

              {/* Progress Slider */}
              <div className="mt-7 space-y-2">
                <input
                  type="range"
                  min={0}
                  max={safeDuration}
                  step={0.1}
                  value={Math.min(currentTime, safeDuration)}
                  onChange={(e) => onSeek(Number(e.target.value))}
                  aria-label="Seek audio position"
                  className="h-1.5 w-full cursor-pointer appearance-none rounded-lg bg-white/15 accent-[#D4AF37]"
                />
                <div className="flex items-center justify-between font-mono text-xs text-zinc-400 tabular-nums">
                  <span>{formatDuration(currentTime)}</span>
                  <span>{formatDuration(safeDuration)}</span>
                </div>
              </div>

              {/* Transport Controls */}
              <div className="mt-6 flex items-center justify-center gap-4 sm:gap-6">
                <button
                  type="button"
                  onClick={onToggleShuffle}
                  className={`rounded-lg p-2.5 transition-colors cursor-pointer ${
                    shuffle ? 'text-[#D4AF37]' : 'text-zinc-400 hover:text-white'
                  }`}
                  aria-label="Toggle shuffle"
                  aria-pressed={shuffle}
                >
                  <Shuffle className="h-4 w-4" />
                </button>

                <button
                  type="button"
                  onClick={onPrevious}
                  className="rounded-lg p-2.5 text-zinc-200 hover:bg-white/5 hover:text-white cursor-pointer"
                  aria-label="Previous track"
                >
                  <SkipBack className="h-5 w-5" />
                </button>

                <button
                  type="button"
                  onClick={onTogglePlay}
                  className="flex h-14 w-14 items-center justify-center rounded-full bg-[#D4AF37] text-[#09090B] shadow-lg hover:bg-[#E5C158] transition-transform active:scale-95 cursor-pointer"
                  aria-label={isPlaying ? 'Pause' : 'Play'}
                >
                  {isPlaying ? (
                    <Pause className="h-6 w-6 fill-current" />
                  ) : (
                    <Play className="h-6 w-6 fill-current ml-0.5" />
                  )}
                </button>

                <button
                  type="button"
                  onClick={onNext}
                  className="rounded-lg p-2.5 text-zinc-200 hover:bg-white/5 hover:text-white cursor-pointer"
                  aria-label="Next track"
                >
                  <SkipForward className="h-5 w-5" />
                </button>

                <button
                  type="button"
                  onClick={onToggleRepeat}
                  className={`rounded-lg p-2.5 transition-colors cursor-pointer ${
                    repeat ? 'text-[#D4AF37]' : 'text-zinc-400 hover:text-white'
                  }`}
                  aria-label="Toggle repeat"
                  aria-pressed={repeat}
                >
                  <Repeat className="h-4 w-4" />
                </button>
              </div>

              {/* Volume & Actions Row */}
              <div className="mt-8 flex flex-wrap items-center justify-between gap-4 border-t border-white/10 pt-6">
                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={onToggleMute}
                    className="rounded-lg p-2 text-zinc-300 hover:bg-white/5 hover:text-white cursor-pointer"
                    aria-label={muted ? 'Unmute' : 'Mute'}
                  >
                    {muted || volume === 0 ? (
                      <VolumeX className="h-4 w-4" />
                    ) : (
                      <Volume2 className="h-4 w-4" />
                    )}
                  </button>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.02}
                    value={muted ? 0 : volume}
                    onChange={(e) => onVolumeChange(Number(e.target.value))}
                    aria-label="Volume"
                    className="h-1 w-24 cursor-pointer appearance-none rounded-lg bg-white/15 accent-[#D4AF37]"
                  />
                </div>

                <div className="flex items-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => onAddToPlaylist(song)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#18181D] px-3.5 py-2 text-xs font-medium text-white hover:border-[#D4AF37] hover:text-[#D4AF37] cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <ListPlus className="h-4 w-4" />
                    Save to Playlist
                  </button>
                  <button
                    type="button"
                    onClick={() => onDownloadOrBuy(song)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-[#D4AF37] px-4 py-2 text-xs font-semibold text-[#09090B] hover:bg-[#E5C158] cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Download className="h-4 w-4" />
                    {song.isFree ? 'Free Download' : formatNaira(song.priceNgn)}
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>

        {/* Studio Queue */}
        <aside className="rounded-2xl border border-white/10 bg-[#121216] p-6 lg:col-span-5">
          <div className="flex items-center justify-between border-b border-white/10 pb-4">
            <div>
              <h2 className="font-display text-lg font-semibold text-white">Up Next Queue</h2>
              <p className="text-xs text-zinc-400">
                <span className="font-mono tabular-nums">{queue.length}</span> tracks loaded
              </p>
            </div>
          </div>

          <div className="mt-4 max-h-[540px] divide-y divide-white/10 overflow-y-auto pr-1">
            {queue.map((item, idx) => {
              const active = item.id === song.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onSelectTrack(item)}
                  className={`flex w-full items-center justify-between gap-3 py-3 text-left transition-colors cursor-pointer ${
                    active ? 'text-[#D4AF37]' : 'text-zinc-200 hover:text-white'
                  }`}
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <span className="w-5 font-mono text-xs text-zinc-500 tabular-nums">
                      {(idx + 1).toString().padStart(2, '0')}
                    </span>
                    <ArtworkImage
                      src={item.artworkUrl}
                      alt={item.title}
                      titleFallback={item.title}
                      className="h-11 w-11 shrink-0 rounded-md border border-white/10"
                    />
                    <div className="min-w-0">
                      <p className={`truncate text-sm font-semibold ${active ? 'text-[#D4AF37]' : 'text-white'}`}>
                        {item.title}
                      </p>
                      <p className="truncate text-xs text-zinc-400">
                        {item.artist} · {item.genre}
                      </p>
                    </div>
                  </div>
                  <span className="font-mono text-xs text-zinc-400 tabular-nums shrink-0">
                    {formatDuration(item.durationSeconds)}
                  </span>
                </button>
              );
            })}
          </div>
        </aside>
      </div>
    </div>
  );
}
