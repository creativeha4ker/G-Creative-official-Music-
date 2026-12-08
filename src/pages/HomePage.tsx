import { ArrowRight, Download, ListPlus, Pause, Play } from 'lucide-react';
import { ArtworkImage } from '../components/ArtworkImage';
import type { PageRoute } from '../components/Navbar';
import { formatDuration, formatNaira } from '../lib/api';
import type { Song } from '../types/music';

interface HomePageProps {
  songs: Song[];
  currentSongId: string | null;
  isPlaying: boolean;
  onPlaySong: (song: Song, queue?: Song[]) => void;
  onViewSong: (song: Song) => void;
  onNavigate: (page: PageRoute) => void;
  onDownloadOrBuy: (song: Song) => void;
  onAddToPlaylist: (song: Song) => void;
}

export function HomePage({
  songs,
  currentSongId,
  isPlaying,
  onPlaySong,
  onViewSong,
  onNavigate,
  onDownloadOrBuy,
  onAddToPlaylist,
}: HomePageProps) {
  const featuredSong = songs[0] ?? null;
  const showcaseSongs = songs.slice(0, 6);

  return (
    <div className="space-y-16 pb-16">
      {/* Section 1: Storefront Hero Split */}
      <section className="mx-auto max-w-7xl px-4 pt-8 sm:px-6 lg:px-8 lg:pt-12">
        <div className="grid grid-cols-1 gap-8 overflow-hidden rounded-2xl border border-white/10 bg-[#121216] lg:grid-cols-12 lg:items-stretch">
          <div className="flex flex-col justify-between p-6 sm:p-10 lg:col-span-6 lg:p-12">
            <div>
              <p className="text-xs font-medium tracking-wider text-[#D4AF37]">
                G-Best Sound · Official Studio Catalog
              </p>
              <h1
                className="mt-4 font-display font-bold tracking-tight text-white"
                style={{ fontSize: 'clamp(2.25rem, 4vw, 3.5rem)', lineHeight: 1.08, textWrap: 'balance' }}
              >
                Modern African Sound, Mastered in Gold.
              </h1>
              <p className="mt-5 max-w-xl text-base leading-relaxed text-zinc-300">
                Stream official Afrobeats, Afro-Soul, Amapiano, Highlife, and Afro-Gospel releases
                produced by G-Creative at G-Best Sound. Download free masters or purchase studio-grade
                WAV and MP3 editions directly in Nigerian Naira.
              </p>
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => onNavigate('library')}
                className="inline-flex items-center gap-2 rounded-lg bg-[#D4AF37] px-6 py-3 text-sm font-semibold text-[#09090B] hover:bg-[#E5C158] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Explore Music Library
                <ArrowRight className="h-4 w-4" />
              </button>

              {featuredSong ? (
                <button
                  type="button"
                  onClick={() => onPlaySong(featuredSong, songs)}
                  className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-[#18181D] px-5 py-3 text-sm font-medium text-white hover:border-[#D4AF37] hover:text-[#D4AF37] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <Play className="h-4 w-4 fill-current" />
                  Stream &ldquo;{featuredSong.title}&rdquo;
                </button>
              ) : null}
            </div>
          </div>

          <div className="relative min-h-[280px] lg:col-span-6 lg:min-h-[460px]">
            <ArtworkImage
              src="/src/assets/images/hero_gbest_studio_1796739899471.jpg"
              alt="G-Best Sound recording studio console with warm gold lighting"
              titleFallback="G-Best Sound Studio"
              className="h-full w-full object-cover"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-[#09090B]/90 via-[#09090B]/30 to-transparent" />
            <div className="absolute inset-x-0 bottom-0 p-6 sm:p-8">
              <p className="text-xs font-medium text-[#D4AF37]">
                Flagship Production House
              </p>
              <p className="mt-1 font-display text-xl font-semibold text-white">
                G-Creative × G-Best Sound
              </p>
              <p className="mt-1 text-xs text-zinc-300">
                24-bit WAV &amp; 320kbps MP3 Masters · Direct Paystack NGN Licensing
              </p>
            </div>
          </div>
        </div>

        {/* 4-Column Studio Metrics Strip */}
        <div className="mt-6 grid grid-cols-2 gap-4 lg:grid-cols-4">
          <div className="rounded-xl border border-white/10 bg-[#121216] p-5">
            <p className="text-xs text-zinc-400">Official Releases</p>
            <p className="mt-1.5 font-mono text-2xl font-semibold text-white tabular-nums">
              {songs.length}
            </p>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#121216] p-5">
            <p className="text-xs text-zinc-400">Production Studio</p>
            <p className="mt-1.5 font-display text-xl font-semibold text-[#D4AF37]">
              G-Best Sound
            </p>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#121216] p-5">
            <p className="text-xs text-zinc-400">Master Formats</p>
            <p className="mt-1.5 font-mono text-xl font-semibold text-white">
              WAV / MP3
            </p>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#121216] p-5">
            <p className="text-xs text-zinc-400">Checkout Currency</p>
            <p className="mt-1.5 font-mono text-xl font-semibold text-white">
              ₦ NGN (Paystack)
            </p>
          </div>
        </div>
      </section>

      {/* Section 2: Featured Releases */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-wrap items-end justify-between gap-4 border-b border-white/10 pb-5">
          <div>
            <h2 className="font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
              Latest Releases
            </h2>
            <p className="mt-1.5 text-sm text-zinc-400">
              Curated singles and studio instrumentals straight from G-Creative.
            </p>
          </div>
          <button
            type="button"
            onClick={() => onNavigate('library')}
            className="inline-flex items-center gap-1.5 text-sm font-medium text-[#D4AF37] hover:text-[#E5C158] cursor-pointer whitespace-nowrap shrink-0"
          >
            View All Catalog
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {showcaseSongs.map((song) => {
            const isThisPlaying = currentSongId === song.id && isPlaying;
            return (
              <article
                key={song.id}
                className="group flex flex-col overflow-hidden rounded-xl border border-white/10 bg-[#121216] transition-transform duration-200 hover:-translate-y-0.5 hover:border-[#D4AF37]/40"
              >
                <div className="relative aspect-square w-full overflow-hidden bg-[#09090B]">
                  <button
                    type="button"
                    onClick={() => onViewSong(song)}
                    className="block h-full w-full cursor-pointer text-left"
                    aria-label={`View details for ${song.title}`}
                  >
                    <ArtworkImage
                      src={song.artworkUrl}
                      alt={`${song.title} album artwork`}
                      titleFallback={song.title}
                      className="h-full w-full transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                  </button>

                  <button
                    type="button"
                    onClick={() => onPlaySong(song, songs)}
                    className="absolute bottom-4 right-4 flex h-12 w-12 items-center justify-center rounded-full bg-[#D4AF37] text-[#09090B] shadow-lg transition-transform duration-150 hover:scale-105 hover:bg-[#E5C158] cursor-pointer"
                    aria-label={isThisPlaying ? `Pause ${song.title}` : `Play ${song.title}`}
                  >
                    {isThisPlaying ? (
                      <Pause className="h-5 w-5 fill-current" />
                    ) : (
                      <Play className="h-5 w-5 fill-current ml-0.5" />
                    )}
                  </button>
                </div>

                <div className="flex flex-1 flex-col justify-between p-5">
                  <div>
                    <p className="text-xs text-zinc-400">
                      {song.genre} · {song.audioFormat.toUpperCase()} ·{' '}
                      <span className="font-mono tabular-nums">{formatDuration(song.durationSeconds)}</span>
                    </p>
                    <button
                      type="button"
                      onClick={() => onViewSong(song)}
                      className="mt-1.5 block text-left font-display text-lg font-semibold text-white hover:text-[#D4AF37] transition-colors cursor-pointer"
                    >
                      {song.title}
                    </button>
                    <p className="mt-0.5 text-sm text-zinc-400">
                      {song.artist} · {song.studio}
                    </p>
                  </div>

                  <div className="mt-5 flex items-center justify-between border-t border-white/10 pt-4">
                    <span className="font-mono text-sm font-semibold text-[#D4AF37] tabular-nums">
                      {song.isFree ? 'Free' : formatNaira(song.priceNgn)}
                    </span>

                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => onAddToPlaylist(song)}
                        className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-white/10 text-zinc-300 hover:border-[#D4AF37] hover:text-[#D4AF37] transition-colors cursor-pointer"
                        aria-label={`Add ${song.title} to playlist`}
                      >
                        <ListPlus className="h-4 w-4" />
                      </button>

                      <button
                        type="button"
                        onClick={() => onDownloadOrBuy(song)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#18181D] px-3 py-1.5 text-xs font-medium text-white hover:border-[#D4AF37] hover:text-[#D4AF37] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                      >
                        <Download className="h-3.5 w-3.5" />
                        {song.isFree ? 'Download' : 'Buy Track'}
                      </button>
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>

      {/* Section 3: Studio Craftsmanship */}
      <section className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-8 rounded-2xl border border-white/10 bg-[#121216] p-8 sm:p-10 lg:grid-cols-3">
          <div>
            <p className="text-xs font-medium text-[#D4AF37]">01. Studio Engineering</p>
            <h3 className="mt-2 font-display text-xl font-semibold text-white">
              Recorded at G-Best Sound
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-zinc-400">
              Every track is mixed and mastered for punchy African percussion, warm analog low-end,
              and crystal-clear vocal headroom across headphones and club systems.
            </p>
          </div>
          <div>
            <p className="text-xs font-medium text-[#D4AF37]">02. Flexible Licensing</p>
            <h3 className="mt-2 font-display text-xl font-semibold text-white">
              Free &amp; Premium Downloads
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-zinc-400">
              Stream the full catalog uninterrupted, download promotional releases free, or unlock
              exclusive paid masters in Nigerian Naira via Paystack.
            </p>
          </div>
          <div>
            <p className="text-xs font-medium text-[#D4AF37]">03. Curated Listening</p>
            <h3 className="mt-2 font-display text-xl font-semibold text-white">
              Personal Playlists
            </h3>
            <p className="mt-2 text-sm leading-relaxed text-zinc-400">
              Build custom playlists in seconds, queue your favorite G-Creative sessions, and carry
              your rotation seamlessly between the library and studio player.
            </p>
          </div>
        </div>
      </section>
    </div>
  );
}
