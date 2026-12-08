import { Maximize2, Pause, Play, SkipBack, SkipForward } from 'lucide-react';
import { formatDuration } from '../lib/api';
import type { Song } from '../types/music';
import { ArtworkImage } from './ArtworkImage';

interface MiniPlayerBarProps {
  song: Song;
  isPlaying: boolean;
  currentTime: number;
  duration: number;
  onTogglePlay: () => void;
  onNext: () => void;
  onPrevious: () => void;
  onSeek: (time: number) => void;
  onOpenPlayer: () => void;
}

export function MiniPlayerBar({
  song,
  isPlaying,
  currentTime,
  duration,
  onTogglePlay,
  onNext,
  onPrevious,
  onSeek,
  onOpenPlayer,
}: MiniPlayerBarProps) {
  const safeDuration = duration > 0 ? duration : song.durationSeconds;
  const progressPct = Math.min(100, Math.max(0, (currentTime / safeDuration) * 100));

  return (
    <div
      className="fixed inset-x-0 bottom-0 z-40 border-t border-white/10 bg-[#0D0D11]/95 backdrop-blur-md"
      role="region"
      aria-label="Audio playback bar"
    >
      {/* Interactive top scrub hairline */}
      <div
        className="h-1 w-full cursor-pointer bg-white/10"
        onClick={(e) => {
          const rect = e.currentTarget.getBoundingClientRect();
          const ratio = Math.min(1, Math.max(0, (e.clientX - rect.left) / rect.width));
          onSeek(ratio * safeDuration);
        }}
      >
        <div
          className="h-full bg-[#D4AF37] transition-all duration-150"
          style={{ width: `${progressPct}%` }}
        />
      </div>

      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
        <button
          type="button"
          onClick={onOpenPlayer}
          className="flex min-w-0 items-center gap-3 text-left cursor-pointer group"
        >
          <ArtworkImage
            src={song.artworkUrl}
            alt={song.title}
            titleFallback={song.title}
            className="h-10 w-10 shrink-0 rounded-md border border-white/10"
          />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-white group-hover:text-[#D4AF37] transition-colors">
              {song.title}
            </p>
            <p className="truncate text-xs text-zinc-400">
              {song.artist} · {song.studio}
            </p>
          </div>
        </button>

        <div className="flex items-center gap-2 sm:gap-4 shrink-0">
          <button
            type="button"
            onClick={onPrevious}
            className="hidden sm:inline-flex h-9 w-9 items-center justify-center rounded-lg text-zinc-300 hover:bg-white/5 hover:text-white cursor-pointer"
            aria-label="Previous track"
          >
            <SkipBack className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={onTogglePlay}
            className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-[#D4AF37] text-[#09090B] hover:bg-[#E5C158] transition-colors cursor-pointer"
            aria-label={isPlaying ? 'Pause' : 'Play'}
          >
            {isPlaying ? <Pause className="h-4 w-4 fill-current" /> : <Play className="h-4 w-4 fill-current ml-0.5" />}
          </button>

          <button
            type="button"
            onClick={onNext}
            className="hidden sm:inline-flex h-9 w-9 items-center justify-center rounded-lg text-zinc-300 hover:bg-white/5 hover:text-white cursor-pointer"
            aria-label="Next track"
          >
            <SkipForward className="h-4 w-4" />
          </button>
        </div>

        <div className="hidden md:flex items-center gap-4 shrink-0">
          <span className="font-mono text-xs text-zinc-400 tabular-nums">
            {formatDuration(currentTime)} / {formatDuration(safeDuration)}
          </span>
          <button
            type="button"
            onClick={onOpenPlayer}
            className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 px-3 py-1.5 text-xs font-medium text-zinc-200 hover:border-[#D4AF37] hover:text-[#D4AF37] transition-colors cursor-pointer whitespace-nowrap shrink-0"
          >
            <Maximize2 className="h-3.5 w-3.5" />
            Open Player
          </button>
        </div>
      </div>
    </div>
  );
}
