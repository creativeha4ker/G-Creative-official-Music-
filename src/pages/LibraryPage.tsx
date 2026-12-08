import {
  Download,
  ListMusic,
  ListPlus,
  Pause,
  Play,
  Plus,
  Search,
  Trash2,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import { ArtworkImage } from '../components/ArtworkImage';
import { formatDuration, formatNaira } from '../lib/api';
import type { Genre, Playlist, Song } from '../types/music';

interface LibraryPageProps {
  songs: Song[];
  playlists: Playlist[];
  currentSongId: string | null;
  isPlaying: boolean;
  onPlaySong: (song: Song, queue?: Song[]) => void;
  onViewSong: (song: Song) => void;
  onDownloadOrBuy: (song: Song) => void;
  onAddToPlaylist: (song: Song) => void;
  onCreatePlaylist: (name: string, description: string, initialSongId?: string) => Promise<void>;
  onRemoveFromPlaylist: (playlistId: string, songId: string) => Promise<void>;
}

const GENRES: ('All' | Genre)[] = [
  'All',
  'Afrobeats',
  'Afro-Soul',
  'Amapiano',
  'Highlife',
  'Afro-Gospel',
  'Afro-Fusion',
];

export function LibraryPage({
  songs,
  playlists,
  currentSongId,
  isPlaying,
  onPlaySong,
  onViewSong,
  onDownloadOrBuy,
  onAddToPlaylist,
  onCreatePlaylist,
  onRemoveFromPlaylist,
}: LibraryPageProps) {
  const [activeTab, setActiveTab] = useState<'catalog' | 'playlists'>('catalog');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedGenre, setSelectedGenre] = useState<'All' | Genre>('All');
  const [priceFilter, setPriceFilter] = useState<'all' | 'free' | 'paid'>('all');

  const [newPlName, setNewPlName] = useState('');
  const [newPlDesc, setNewPlDesc] = useState('');
  const [creatingPl, setCreatingPl] = useState(false);

  const filteredSongs = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return songs.filter((song) => {
      if (selectedGenre !== 'All' && song.genre !== selectedGenre) return false;
      if (priceFilter === 'free' && !song.isFree) return false;
      if (priceFilter === 'paid' && song.isFree) return false;
      if (!q) return true;
      return (
        song.title.toLowerCase().includes(q) ||
        song.artist.toLowerCase().includes(q) ||
        song.genre.toLowerCase().includes(q) ||
        song.description.toLowerCase().includes(q)
      );
    });
  }, [songs, searchQuery, selectedGenre, priceFilter]);

  const handleCreatePlaylist = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newPlName.trim()) return;
    setCreatingPl(true);
    try {
      await onCreatePlaylist(newPlName.trim(), newPlDesc.trim());
      setNewPlName('');
      setNewPlDesc('');
    } finally {
      setCreatingPl(false);
    }
  };

  return (
    <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8 space-y-8">
      {/* Header & Top Segmented View Switch */}
      <div className="flex flex-col gap-5 border-b border-white/10 pb-6 md:flex-row md:items-end md:justify-between">
        <div>
          <p className="text-xs font-medium text-[#D4AF37]">G-Best Sound Catalog</p>
          <h1 className="mt-1.5 font-display text-3xl font-bold tracking-tight text-white">
            Music Library
          </h1>
          <p className="mt-1 text-sm text-zinc-400">
            Browse, search, stream, build playlists, and download official G-Creative tracks.
          </p>
        </div>

        <div className="inline-flex rounded-lg border border-white/10 bg-[#121216] p-1 self-start">
          <button
            type="button"
            onClick={() => setActiveTab('catalog')}
            className={`rounded-md px-4 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'catalog'
                ? 'bg-[#D4AF37] text-[#09090B] font-semibold'
                : 'text-zinc-300 hover:text-white'
            }`}
          >
            All Songs ({songs.length})
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('playlists')}
            className={`rounded-md px-4 py-2 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              activeTab === 'playlists'
                ? 'bg-[#D4AF37] text-[#09090B] font-semibold'
                : 'text-zinc-300 hover:text-white'
            }`}
          >
            Playlists ({playlists.length})
          </button>
        </div>
      </div>

      {activeTab === 'catalog' ? (
        <>
          {/* Search & Filters */}
          <div className="space-y-4">
            <div className="flex flex-col gap-3 md:flex-row md:items-center">
              <div className="relative flex-1">
                <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                <input
                  type="search"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search by title, genre, or studio mood..."
                  aria-label="Search music library"
                  className="w-full rounded-lg border border-white/15 bg-[#121216] py-2.5 pl-10 pr-4 text-sm text-white placeholder:text-zinc-500 focus:border-[#D4AF37] focus:outline-none"
                />
              </div>

              <div className="inline-flex rounded-lg border border-white/10 bg-[#121216] p-1 shrink-0">
                {(['all', 'free', 'paid'] as const).map((mode) => (
                  <button
                    key={mode}
                    type="button"
                    onClick={() => setPriceFilter(mode)}
                    className={`rounded-md px-3 py-1.5 text-xs font-medium capitalize transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      priceFilter === mode
                        ? 'bg-white text-[#09090B] font-semibold'
                        : 'text-zinc-400 hover:text-white'
                    }`}
                  >
                    {mode === 'all' ? 'All Pricing' : mode === 'free' ? 'Free' : 'Paid'}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              {GENRES.map((genre) => (
                <button
                  key={genre}
                  type="button"
                  onClick={() => setSelectedGenre(genre)}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    selectedGenre === genre
                      ? 'border-[#D4AF37] bg-[#D4AF37]/15 text-[#D4AF37]'
                      : 'border-white/10 bg-[#121216] text-zinc-300 hover:border-white/25 hover:text-white'
                  }`}
                >
                  {genre}
                </button>
              ))}
            </div>
          </div>

          {/* Results */}
          {filteredSongs.length === 0 ? (
            <div className="rounded-xl border border-white/10 bg-[#121216] p-12 text-center">
              <p className="font-display text-lg font-semibold text-white">No matching tracks found</p>
              <p className="mt-1 text-sm text-zinc-400">
                Try clearing your search query or selecting another African genre.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSearchQuery('');
                  setSelectedGenre('All');
                  setPriceFilter('all');
                }}
                className="mt-5 rounded-lg border border-white/15 px-4 py-2 text-xs font-medium text-white hover:border-[#D4AF37] hover:text-[#D4AF37] cursor-pointer"
              >
                Reset Filters
              </button>
            </div>
          ) : (
            <div className="divide-y divide-white/10 overflow-hidden rounded-xl border border-white/10 bg-[#121216]">
              {filteredSongs.map((song, idx) => {
                const isThisPlaying = currentSongId === song.id && isPlaying;
                return (
                  <div
                    key={song.id}
                    className="flex flex-col gap-4 p-4 transition-colors hover:bg-white/[0.02] sm:flex-row sm:items-center sm:justify-between sm:px-6"
                  >
                    <div className="flex min-w-0 items-center gap-4">
                      <span className="hidden w-6 font-mono text-xs text-zinc-500 tabular-nums sm:inline-block">
                        {(idx + 1).toString().padStart(2, '0')}
                      </span>

                      <button
                        type="button"
                        onClick={() => onPlaySong(song, filteredSongs)}
                        className="relative h-14 w-14 shrink-0 overflow-hidden rounded-lg border border-white/10 cursor-pointer group"
                        aria-label={isThisPlaying ? `Pause ${song.title}` : `Play ${song.title}`}
                      >
                        <ArtworkImage
                          src={song.artworkUrl}
                          alt={song.title}
                          titleFallback={song.title}
                          className="h-full w-full"
                        />
                        <div className="absolute inset-0 flex items-center justify-center bg-black/50 opacity-0 transition-opacity group-hover:opacity-100">
                          {isThisPlaying ? (
                            <Pause className="h-5 w-5 text-[#D4AF37] fill-current" />
                          ) : (
                            <Play className="h-5 w-5 text-[#D4AF37] fill-current ml-0.5" />
                          )}
                        </div>
                      </button>

                      <div className="min-w-0">
                        <button
                          type="button"
                          onClick={() => onViewSong(song)}
                          className="block truncate text-left font-display text-base font-semibold text-white hover:text-[#D4AF37] transition-colors cursor-pointer"
                        >
                          {song.title}
                        </button>
                        <p className="mt-0.5 truncate text-xs text-zinc-400">
                          {song.artist} · {song.genre} · {song.audioFormat.toUpperCase()} ·{' '}
                          <span className="font-mono tabular-nums">{song.bpm} BPM</span>
                        </p>
                      </div>
                    </div>

                    <div className="flex flex-wrap items-center justify-between gap-3 sm:justify-end">
                      <div className="flex items-center gap-4 text-xs text-zinc-400">
                        <span className="font-mono tabular-nums">
                          {formatDuration(song.durationSeconds)}
                        </span>
                        <span className="font-mono text-sm font-semibold text-[#D4AF37] tabular-nums">
                          {song.isFree ? 'Free' : formatNaira(song.priceNgn)}
                        </span>
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => onPlaySong(song, filteredSongs)}
                          className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                            isThisPlaying
                              ? 'bg-[#D4AF37] text-[#09090B]'
                              : 'border border-white/15 bg-[#18181D] text-white hover:border-[#D4AF37] hover:text-[#D4AF37]'
                          }`}
                        >
                          {isThisPlaying ? <Pause className="h-3.5 w-3.5" /> : <Play className="h-3.5 w-3.5" />}
                          {isThisPlaying ? 'Playing' : 'Stream'}
                        </button>

                        <button
                          type="button"
                          onClick={() => onAddToPlaylist(song)}
                          className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/15 bg-[#18181D] text-zinc-300 hover:border-[#D4AF37] hover:text-[#D4AF37] cursor-pointer"
                          aria-label={`Add ${song.title} to playlist`}
                        >
                          <ListPlus className="h-4 w-4" />
                        </button>

                        <button
                          type="button"
                          onClick={() => onDownloadOrBuy(song)}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#D4AF37] px-3.5 py-2 text-xs font-semibold text-[#09090B] hover:bg-[#E5C158] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          <Download className="h-3.5 w-3.5" />
                          {song.isFree ? 'Free' : formatNaira(song.priceNgn)}
                        </button>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </>
      ) : (
        /* Playlists Tab */
        <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
          <div className="lg:col-span-4">
            <form
              onSubmit={handleCreatePlaylist}
              className="rounded-xl border border-white/10 bg-[#121216] p-6 space-y-4"
            >
              <div className="flex items-center gap-2 text-white">
                <ListMusic className="h-5 w-5 text-[#D4AF37]" />
                <h2 className="font-display text-lg font-semibold">Create Playlist</h2>
              </div>
              <p className="text-xs leading-relaxed text-zinc-400">
                Assemble your own rotation of G-Creative tracks and play them back-to-back.
              </p>

              <div>
                <label htmlFor="pl-name" className="block text-xs font-medium text-zinc-300">
                  Playlist Name
                </label>
                <input
                  id="pl-name"
                  type="text"
                  required
                  value={newPlName}
                  onChange={(e) => setNewPlName(e.target.value)}
                  placeholder="e.g. Lagos Morning Drive"
                  className="mt-1.5 w-full rounded-lg border border-white/15 bg-[#09090B] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-[#D4AF37] focus:outline-none"
                />
              </div>

              <div>
                <label htmlFor="pl-desc" className="block text-xs font-medium text-zinc-300">
                  Description
                </label>
                <input
                  id="pl-desc"
                  type="text"
                  value={newPlDesc}
                  onChange={(e) => setNewPlDesc(e.target.value)}
                  placeholder="Mood or occasion"
                  className="mt-1.5 w-full rounded-lg border border-white/15 bg-[#09090B] px-3.5 py-2.5 text-sm text-white placeholder:text-zinc-500 focus:border-[#D4AF37] focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={creatingPl || !newPlName.trim()}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-[#D4AF37] px-4 py-2.5 text-sm font-semibold text-[#09090B] hover:bg-[#E5C158] disabled:opacity-50 cursor-pointer"
              >
                <Plus className="h-4 w-4" />
                {creatingPl ? 'Creating...' : 'Create Playlist'}
              </button>
            </form>
          </div>

          <div className="lg:col-span-8 space-y-6">
            {playlists.map((playlist) => {
              const playlistSongs = playlist.songIds
                .map((id) => songs.find((s) => s.id === id))
                .filter((s): s is Song => Boolean(s));

              return (
                <div
                  key={playlist.id}
                  className="rounded-xl border border-white/10 bg-[#121216] p-6"
                >
                  <div className="flex flex-wrap items-start justify-between gap-4 border-b border-white/10 pb-4">
                    <div>
                      <h3 className="font-display text-xl font-semibold text-white">
                        {playlist.name}
                      </h3>
                      <p className="mt-1 text-xs text-zinc-400">
                        {playlist.description || 'Curated listener playlist'} ·{' '}
                        <span className="font-mono tabular-nums">{playlistSongs.length}</span> tracks
                      </p>
                    </div>
                    {playlistSongs.length > 0 ? (
                      <button
                        type="button"
                        onClick={() => onPlaySong(playlistSongs[0], playlistSongs)}
                        className="inline-flex items-center gap-2 rounded-lg bg-[#D4AF37] px-4 py-2 text-xs font-semibold text-[#09090B] hover:bg-[#E5C158] cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <Play className="h-3.5 w-3.5 fill-current" />
                        Play All
                      </button>
                    ) : null}
                  </div>

                  {playlistSongs.length === 0 ? (
                    <p className="pt-4 text-sm text-zinc-400">
                      This playlist is empty. Switch to All Songs and click the playlist icon on any track to add it.
                    </p>
                  ) : (
                    <div className="mt-3 divide-y divide-white/10">
                      {playlistSongs.map((track) => (
                        <div
                          key={track.id}
                          className="flex items-center justify-between gap-4 py-3"
                        >
                          <div className="flex min-w-0 items-center gap-3">
                            <ArtworkImage
                              src={track.artworkUrl}
                              alt={track.title}
                              titleFallback={track.title}
                              className="h-10 w-10 shrink-0 rounded-md border border-white/10"
                            />
                            <div className="min-w-0">
                              <button
                                type="button"
                                onClick={() => onPlaySong(track, playlistSongs)}
                                className="truncate text-left text-sm font-medium text-white hover:text-[#D4AF37] cursor-pointer"
                              >
                                {track.title}
                              </button>
                              <p className="truncate text-xs text-zinc-400">
                                {track.artist} · {track.genre}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0">
                            <button
                              type="button"
                              onClick={() => onPlaySong(track, playlistSongs)}
                              className="rounded-lg p-2 text-zinc-300 hover:bg-white/5 hover:text-[#D4AF37] cursor-pointer"
                              aria-label={`Play ${track.title}`}
                            >
                              <Play className="h-4 w-4" />
                            </button>
                            <button
                              type="button"
                              onClick={() => onRemoveFromPlaylist(playlist.id, track.id)}
                              className="rounded-lg p-2 text-zinc-400 hover:bg-white/5 hover:text-red-400 cursor-pointer"
                              aria-label={`Remove ${track.title} from ${playlist.name}`}
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
