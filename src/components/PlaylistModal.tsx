import { Check, Plus, X } from 'lucide-react';
import { useState } from 'react';
import type { Playlist, Song } from '../types/music';

interface PlaylistModalProps {
  song: Song;
  playlists: Playlist[];
  onAddToPlaylist: (playlistId: string, songId: string) => Promise<void>;
  onCreatePlaylist: (name: string, description: string, initialSongId: string) => Promise<void>;
  onClose: () => void;
}

export function PlaylistModal({
  song,
  playlists,
  onAddToPlaylist,
  onCreatePlaylist,
  onClose,
}: PlaylistModalProps) {
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) return;
    setSubmitting(true);
    try {
      await onCreatePlaylist(name.trim(), description.trim(), song.id);
      setName('');
      setDescription('');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-labelledby="playlist-modal-title"
    >
      <div className="w-full max-w-md rounded-xl border border-white/15 bg-[#121216] p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4 border-b border-white/10 pb-4">
          <div>
            <h2 id="playlist-modal-title" className="font-display text-lg font-semibold text-white">
              Add to Playlist
            </h2>
            <p className="mt-1 text-xs text-zinc-400">
              {song.title} · {song.artist}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-2 text-zinc-400 hover:bg-white/5 hover:text-white cursor-pointer"
            aria-label="Close playlist modal"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 max-h-52 space-y-2 overflow-y-auto pr-1">
          {playlists.map((pl) => {
            const alreadyIn = pl.songIds.includes(song.id);
            return (
              <button
                key={pl.id}
                type="button"
                disabled={alreadyIn || submitting}
                onClick={() => onAddToPlaylist(pl.id, song.id)}
                className="flex w-full items-center justify-between rounded-lg border border-white/10 bg-[#09090B] px-3.5 py-2.5 text-left hover:border-[#D4AF37]/60 disabled:opacity-75 cursor-pointer"
              >
                <div className="min-w-0">
                  <p className="truncate text-sm font-medium text-white">{pl.name}</p>
                  <p className="text-xs text-zinc-400">{pl.songIds.length} tracks</p>
                </div>
                {alreadyIn ? (
                  <span className="inline-flex items-center gap-1 text-xs font-medium text-[#D4AF37]">
                    <Check className="h-3.5 w-3.5" /> Added
                  </span>
                ) : (
                  <Plus className="h-4 w-4 text-zinc-400" />
                )}
              </button>
            );
          })}
        </div>

        <form onSubmit={handleCreate} className="mt-5 border-t border-white/10 pt-4 space-y-3">
          <p className="text-xs font-medium text-zinc-300">Create New Playlist</p>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="Playlist name (e.g. Weekend Vibes)"
            required
            className="w-full rounded-lg border border-white/15 bg-[#09090B] px-3.5 py-2 text-sm text-white placeholder:text-zinc-500 focus:border-[#D4AF37] focus:outline-none"
          />
          <input
            type="text"
            value={description}
            onChange={(e) => setDescription(e.target.value)}
            placeholder="Short note (optional)"
            className="w-full rounded-lg border border-white/15 bg-[#09090B] px-3.5 py-2 text-sm text-white placeholder:text-zinc-500 focus:border-[#D4AF37] focus:outline-none"
          />
          <button
            type="submit"
            disabled={submitting || !name.trim()}
            className="w-full rounded-lg bg-[#D4AF37] px-4 py-2.5 text-sm font-semibold text-[#09090B] hover:bg-[#E5C158] disabled:opacity-50 cursor-pointer"
          >
            Create &amp; Add Track
          </button>
        </form>
      </div>
    </div>
  );
}
