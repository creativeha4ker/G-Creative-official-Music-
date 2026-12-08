import { useCallback, useEffect, useRef, useState } from 'react';
import { CheckoutModal } from './components/CheckoutModal';
import { MiniPlayerBar } from './components/MiniPlayerBar';
import { Navbar, type PageRoute } from './components/Navbar';
import { PlaylistModal } from './components/PlaylistModal';
import {
  AUTHORIZED_OWNER_EMAIL,
  createPlaylist,
  fetchIntegrationStatus,
  fetchPlaylists,
  fetchSongs,
  recordPlay,
  updatePlaylistSong,
  verifyAdminAuthorization,
  verifyPaystackPayment,
} from './lib/api';
import { getSupabaseClient } from './lib/supabase';
import { AdminDashboardPage } from './pages/AdminDashboardPage';
import { AdminLoginPage } from './pages/AdminLoginPage';
import { HomePage } from './pages/HomePage';
import { LibraryPage } from './pages/LibraryPage';
import { LoginPage } from './pages/LoginPage';
import { MusicPlayerPage } from './pages/MusicPlayerPage';
import { SongDetailsPage } from './pages/SongDetailsPage';
import type { AuthUser, IntegrationStatus, Playlist, Song } from './types/music';

function parsePathToRoute(pathname: string): { page: PageRoute; songId?: string } {
  const clean = pathname.replace(/\/+$/, '') || '/';
  if (clean === '/admin') return { page: 'admin' };
  if (clean === '/admin/login') return { page: 'admin-login' };
  if (clean === '/library') return { page: 'library' };
  if (clean === '/player') return { page: 'player' };
  if (clean === '/login') return { page: 'login' };
  if (clean.startsWith('/song/')) {
    return { page: 'song-details', songId: decodeURIComponent(clean.slice(6)) };
  }
  return { page: 'home' };
}

function routeToPath(page: PageRoute, songId?: string): string {
  switch (page) {
    case 'admin':
      return '/admin';
    case 'admin-login':
      return '/admin/login';
    case 'library':
      return '/library';
    case 'player':
      return '/player';
    case 'login':
      return '/login';
    case 'song-details':
      return songId ? `/song/${encodeURIComponent(songId)}` : '/library';
    default:
      return '/';
  }
}

export default function App() {
  const initialRoute = parsePathToRoute(window.location.pathname);
  const [page, setPage] = useState<PageRoute>(initialRoute.page);
  const [pendingSongId, setPendingSongId] = useState<string | undefined>(initialRoute.songId);
  const [songs, setSongs] = useState<Song[]>([]);
  const [playlists, setPlaylists] = useState<Playlist[]>([]);
  const [selectedSong, setSelectedSong] = useState<Song | null>(null);
  const [loadingCatalog, setLoadingCatalog] = useState(true);

  const [user, setUser] = useState<AuthUser | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [integrationStatus, setIntegrationStatus] = useState<IntegrationStatus | null>(null);

  const [verifiedPurchases, setVerifiedPurchases] = useState<Record<string, string>>({});
  const [checkoutSong, setCheckoutSong] = useState<Song | null>(null);
  const [playlistModalSong, setPlaylistModalSong] = useState<Song | null>(null);
  const [toastMessage, setToastMessage] = useState<string | null>(null);

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [queue, setQueue] = useState<Song[]>([]);
  const [currentSong, setCurrentSong] = useState<Song | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [volume, setVolume] = useState(0.85);
  const [muted, setMuted] = useState(false);
  const [shuffle, setShuffle] = useState(false);
  const [repeat, setRepeat] = useState(false);

  const navigate = useCallback((nextPage: PageRoute, song?: Song) => {
    if (song) {
      setSelectedSong(song);
    }
    const targetPath = routeToPath(nextPage, song?.id);
    if (window.location.pathname !== targetPath) {
      window.history.pushState({}, '', targetPath);
    }
    setPage(nextPage);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    const onPopState = () => {
      const parsed = parsePathToRoute(window.location.pathname);
      setPage(parsed.page);
      setPendingSongId(parsed.songId);
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
    setTimeout(() => {
      setToastMessage((prev) => (prev === msg ? null : prev));
    }, 4500);
  }, []);

  const refreshCatalog = useCallback(
    async (activeToken: string | null = token, activeUser: AuthUser | null = user) => {
      const isOwner = activeUser?.role === 'owner' && activeUser.email.toLowerCase() === AUTHORIZED_OWNER_EMAIL;
      const [fetchedSongs, fetchedPlaylists] = await Promise.all([
        fetchSongs(activeToken, isOwner),
        fetchPlaylists(activeToken),
      ]);
      setSongs(fetchedSongs);
      setPlaylists(fetchedPlaylists);
      setQueue((prev) => (prev.length === 0 ? fetchedSongs.filter((s) => s.published) : prev));
      return fetchedSongs;
    },
    [token, user]
  );

  // Initial load: integration status, Supabase session + admin_users verification, catalog, Paystack callback
  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const status = await fetchIntegrationStatus();
        if (!active) return;
        setIntegrationStatus(status);

        let initialUser: AuthUser | null = null;
        let initialToken: string | null = null;

        const supabase = getSupabaseClient();
        if (supabase && status.supabaseConfigured) {
          const { data } = await supabase.auth.getSession();
          if (data.session?.user?.email) {
            const email = data.session.user.email.toLowerCase();
            initialToken = data.session.access_token;
            if (email === AUTHORIZED_OWNER_EMAIL) {
              try {
                const adminCheck = await verifyAdminAuthorization(initialToken);
                initialUser = adminCheck.user;
              } catch {
                initialUser = {
                  email,
                  name: email.split('@')[0],
                  role: 'listener',
                  provider: 'supabase',
                };
              }
            } else {
              initialUser = {
                email,
                name:
                  (typeof data.session.user.user_metadata?.full_name === 'string' &&
                    data.session.user.user_metadata.full_name) ||
                  email.split('@')[0],
                role: 'listener',
                provider: 'supabase',
              };
            }
            if (active) {
              setToken(initialToken);
              setUser(initialUser);
            }
          }
        }

        const loadedSongs = await refreshCatalog(initialToken, initialUser);
        if (active && pendingSongId) {
          const match = loadedSongs.find((s) => s.id === pendingSongId);
          if (match) setSelectedSong(match);
        }

        const params = new URLSearchParams(window.location.search);
        const payRef = params.get('paystack_ref') || params.get('reference');
        const paySongId = params.get('song_id');
        if (payRef && paySongId) {
          try {
            const verified = await verifyPaystackPayment(payRef, paySongId);
            if (verified.verified && active) {
              setVerifiedPurchases((prev) => ({ ...prev, [paySongId]: payRef }));
              showToast('Paystack payment verified. Your master download is unlocked.');
              window.history.replaceState({}, '', '/');
            }
          } catch (err) {
            if (active) {
              showToast(err instanceof Error ? err.message : 'Paystack verification could not be completed.');
            }
          }
        }
      } finally {
        if (active) setLoadingCatalog(false);
      }
    })();

    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    const el = audioRef.current;
    if (!el) return;
    el.volume = volume;
    el.muted = muted;
  }, [volume, muted]);

  const startTrack = useCallback(
    (song: Song, newQueue?: Song[]) => {
      if (newQueue && newQueue.length > 0) {
        setQueue(newQueue);
      } else if (queue.length === 0) {
        setQueue(songs.filter((s) => s.published));
      }

      const el = audioRef.current;
      if (!el) return;

      if (currentSong?.id === song.id) {
        if (isPlaying) {
          el.pause();
          setIsPlaying(false);
        } else {
          void el.play().then(() => setIsPlaying(true)).catch(() => {});
        }
        return;
      }

      setCurrentSong(song);
      setCurrentTime(0);
      setDuration(song.durationSeconds);

      const streamSrc = `/api/songs/${encodeURIComponent(song.id)}/stream`;
      el.src = streamSrc;
      el.load();
      void el
        .play()
        .then(() => {
          setIsPlaying(true);
          void recordPlay(song.id);
        })
        .catch(() => {
          setIsPlaying(false);
        });
    },
    [currentSong?.id, isPlaying, queue.length, songs]
  );

  const handleTogglePlay = useCallback(() => {
    const el = audioRef.current;
    if (!el || !currentSong) return;
    if (isPlaying) {
      el.pause();
      setIsPlaying(false);
    } else {
      void el.play().then(() => setIsPlaying(true)).catch(() => {});
    }
  }, [currentSong, isPlaying]);

  const handleNext = useCallback(() => {
    const activeQueue = queue.length > 0 ? queue : songs.filter((s) => s.published);
    if (activeQueue.length === 0) return;
    if (shuffle && activeQueue.length > 1) {
      const candidates = activeQueue.filter((s) => s.id !== currentSong?.id);
      const next = candidates[Math.floor(Math.random() * candidates.length)];
      if (next) startTrack(next, activeQueue);
      return;
    }
    const idx = activeQueue.findIndex((s) => s.id === currentSong?.id);
    const next = activeQueue[(idx + 1) % activeQueue.length];
    if (next) startTrack(next, activeQueue);
  }, [currentSong?.id, queue, shuffle, songs, startTrack]);

  const handlePrevious = useCallback(() => {
    const el = audioRef.current;
    if (el && el.currentTime > 3) {
      el.currentTime = 0;
      setCurrentTime(0);
      return;
    }
    const activeQueue = queue.length > 0 ? queue : songs.filter((s) => s.published);
    if (activeQueue.length === 0) return;
    const idx = activeQueue.findIndex((s) => s.id === currentSong?.id);
    const prevIdx = idx <= 0 ? activeQueue.length - 1 : idx - 1;
    const prev = activeQueue[prevIdx];
    if (prev) startTrack(prev, activeQueue);
  }, [currentSong?.id, queue, songs, startTrack]);

  const handleSeek = useCallback((time: number) => {
    const el = audioRef.current;
    if (!el) return;
    el.currentTime = time;
    setCurrentTime(time);
  }, []);

  const handleDownloadOrBuy = useCallback(
    (song: Song) => {
      const ref = verifiedPurchases[song.id];
      const isOwner = user?.role === 'owner';
      if (song.isFree || ref || isOwner) {
        const query = ref ? `?reference=${encodeURIComponent(ref)}` : '';
        const anchor = document.createElement('a');
        anchor.href = `/api/songs/${encodeURIComponent(song.id)}/download${query}`;
        anchor.download = `${song.title}.${song.audioFormat}`;
        document.body.appendChild(anchor);
        anchor.click();
        document.body.removeChild(anchor);
        showToast(`Downloading "${song.title}" (${song.audioFormat.toUpperCase()}).`);
        return;
      }
      setCheckoutSong(song);
    },
    [showToast, user?.role, verifiedPurchases]
  );

  const handleAddToPlaylist = async (playlistId: string, songId: string) => {
    const updated = await updatePlaylistSong(token, playlistId, { addSongId: songId });
    setPlaylists((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
    showToast(`Saved track to "${updated.name}".`);
  };

  const handleCreatePlaylist = async (name: string, description: string, initialSongId?: string) => {
    const created = await createPlaylist(token, name, description, initialSongId ? [initialSongId] : []);
    setPlaylists((prev) => [created, ...prev]);
    showToast(`Playlist "${created.name}" created.`);
  };

  const handleRemoveFromPlaylist = async (playlistId: string, songId: string) => {
    const updated = await updatePlaylistSong(token, playlistId, { removeSongId: songId });
    setPlaylists((prev) => prev.map((p) => (p.id === updated.id ? updated : p)));
  };

  const handleAuthenticated = async (authUser: AuthUser, authToken: string) => {
    setUser(authUser);
    setToken(authToken);
    const status = await fetchIntegrationStatus();
    setIntegrationStatus(status);
    await refreshCatalog(authToken, authUser);
    if (authUser.role === 'owner' && authUser.email.toLowerCase() === AUTHORIZED_OWNER_EMAIL) {
      navigate('admin');
      showToast(`Owner verified (${authUser.email}). Redirected to /admin.`);
    } else {
      navigate('library');
      showToast(`Welcome back, ${authUser.name}.`);
    }
  };

  const handleLogout = async () => {
    const supabase = getSupabaseClient();
    if (supabase && user?.provider === 'supabase') {
      await supabase.auth.signOut();
    }
    setUser(null);
    setToken(null);
    await refreshCatalog(null, null);
    if (page === 'admin') navigate('home');
    showToast('Signed out.');
  };

  const publicSongs = songs.filter((s) => s.published);
  const showMiniBar = Boolean(currentSong) && page !== 'player';

  return (
    <div className="flex min-h-screen flex-col bg-[#09090B] text-[#FAFAFA]">
      <audio
        ref={audioRef}
        preload="metadata"
        onTimeUpdate={() => {
          if (audioRef.current) setCurrentTime(audioRef.current.currentTime);
        }}
        onLoadedMetadata={() => {
          if (audioRef.current && Number.isFinite(audioRef.current.duration)) {
            setDuration(audioRef.current.duration);
          }
        }}
        onEnded={() => {
          if (repeat && audioRef.current) {
            audioRef.current.currentTime = 0;
            void audioRef.current.play();
          } else {
            handleNext();
          }
        }}
      />

      <Navbar
        currentPage={page}
        onNavigate={(nextPage) => navigate(nextPage)}
        user={user}
        onLogout={handleLogout}
      />

      {toastMessage ? (
        <div
          role="status"
          className="fixed right-4 top-16 z-50 rounded-lg border border-[#D4AF37]/40 bg-[#121216] px-4 py-2.5 text-xs font-medium text-white shadow-xl"
        >
          {toastMessage}
        </div>
      ) : null}

      <main className={`flex-1 ${showMiniBar ? 'pb-20' : ''}`}>
        {loadingCatalog ? (
          <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
            <div className="h-64 animate-pulse rounded-2xl border border-white/10 bg-[#121216]" />
          </div>
        ) : page === 'home' ? (
          <HomePage
            songs={publicSongs}
            currentSongId={currentSong?.id ?? null}
            isPlaying={isPlaying}
            onPlaySong={(song, q) => startTrack(song, q)}
            onViewSong={(song) => navigate('song-details', song)}
            onNavigate={(p) => navigate(p)}
            onDownloadOrBuy={handleDownloadOrBuy}
            onAddToPlaylist={(song) => setPlaylistModalSong(song)}
          />
        ) : page === 'library' ? (
          <LibraryPage
            songs={publicSongs}
            playlists={playlists}
            currentSongId={currentSong?.id ?? null}
            isPlaying={isPlaying}
            onPlaySong={(song, q) => startTrack(song, q)}
            onViewSong={(song) => navigate('song-details', song)}
            onDownloadOrBuy={handleDownloadOrBuy}
            onAddToPlaylist={(song) => setPlaylistModalSong(song)}
            onCreatePlaylist={handleCreatePlaylist}
            onRemoveFromPlaylist={handleRemoveFromPlaylist}
          />
        ) : page === 'song-details' && selectedSong ? (
          <SongDetailsPage
            song={songs.find((s) => s.id === selectedSong.id) ?? selectedSong}
            allSongs={publicSongs}
            currentSongId={currentSong?.id ?? null}
            isPlaying={isPlaying}
            purchasedRef={verifiedPurchases[selectedSong.id]}
            onBack={() => navigate('library')}
            onPlaySong={(song, q) => startTrack(song, q)}
            onViewSong={(song) => navigate('song-details', song)}
            onDownloadOrBuy={handleDownloadOrBuy}
            onAddToPlaylist={(song) => setPlaylistModalSong(song)}
          />
        ) : page === 'player' ? (
          <MusicPlayerPage
            song={currentSong ?? publicSongs[0] ?? null}
            queue={queue.length > 0 ? queue : publicSongs}
            isPlaying={isPlaying}
            currentTime={currentTime}
            duration={duration}
            volume={volume}
            muted={muted}
            shuffle={shuffle}
            repeat={repeat}
            onTogglePlay={() => {
              if (!currentSong && publicSongs[0]) {
                startTrack(publicSongs[0], publicSongs);
              } else {
                handleTogglePlay();
              }
            }}
            onNext={handleNext}
            onPrevious={handlePrevious}
            onSeek={handleSeek}
            onVolumeChange={(v) => {
              setVolume(v);
              if (v > 0 && muted) setMuted(false);
            }}
            onToggleMute={() => setMuted((m) => !m)}
            onToggleShuffle={() => setShuffle((s) => !s)}
            onToggleRepeat={() => setRepeat((r) => !r)}
            onSelectTrack={(song) => startTrack(song, queue.length > 0 ? queue : publicSongs)}
            onDownloadOrBuy={handleDownloadOrBuy}
            onAddToPlaylist={(song) => setPlaylistModalSong(song)}
            onGoLibrary={() => navigate('library')}
          />
        ) : page === 'login' ? (
          <LoginPage
            integrationStatus={integrationStatus}
            onAuthenticated={handleAuthenticated}
            onOpenAdminLogin={() => navigate('admin-login')}
          />
        ) : page === 'admin-login' ? (
          <AdminLoginPage
            integrationStatus={integrationStatus}
            onAuthorizedOwnerLogin={handleAuthenticated}
            onBackHome={() => navigate('home')}
          />
        ) : page === 'admin' ? (
          <AdminDashboardPage
            user={user}
            token={token}
            songs={songs}
            integrationStatus={integrationStatus}
            onRefreshCatalog={() => refreshCatalog(token, user).then(() => undefined)}
            onGoLogin={() => navigate('admin-login')}
            onGoLibrary={() => navigate('library')}
          />
        ) : (
          <HomePage
            songs={publicSongs}
            currentSongId={currentSong?.id ?? null}
            isPlaying={isPlaying}
            onPlaySong={(song, q) => startTrack(song, q)}
            onViewSong={(song) => navigate('song-details', song)}
            onNavigate={(p) => navigate(p)}
            onDownloadOrBuy={handleDownloadOrBuy}
            onAddToPlaylist={(song) => setPlaylistModalSong(song)}
          />
        )}
      </main>

      <footer className="border-t border-white/10 bg-[#09090B]">
        <div className="mx-auto flex max-w-7xl flex-col gap-4 px-4 py-8 text-xs text-zinc-400 sm:flex-row sm:items-center sm:justify-between sm:px-6 lg:px-8">
          <p>
            &copy; {new Date().getFullYear()} G-Creative Official Music · Recorded &amp; Mastered at G-Best Sound
          </p>
          <div className="flex flex-wrap items-center gap-6">
            <button
              type="button"
              onClick={() => navigate('home')}
              className="hover:text-[#D4AF37] cursor-pointer"
            >
              Home
            </button>
            <button
              type="button"
              onClick={() => navigate('library')}
              className="hover:text-[#D4AF37] cursor-pointer"
            >
              Music Library
            </button>
            <button
              type="button"
              onClick={() => navigate('player')}
              className="hover:text-[#D4AF37] cursor-pointer"
            >
              Music Player
            </button>
            <button
              type="button"
              onClick={() => navigate(user?.role === 'owner' ? 'admin' : 'admin-login')}
              className="hover:text-[#D4AF37] cursor-pointer"
            >
              {user?.role === 'owner' ? 'Owner Dashboard' : 'Admin Login'}
            </button>
          </div>
        </div>
      </footer>

      {showMiniBar && currentSong ? (
        <MiniPlayerBar
          song={currentSong}
          isPlaying={isPlaying}
          currentTime={currentTime}
          duration={duration}
          onTogglePlay={handleTogglePlay}
          onNext={handleNext}
          onPrevious={handlePrevious}
          onSeek={handleSeek}
          onOpenPlayer={() => navigate('player')}
        />
      ) : null}

      {checkoutSong ? (
        <CheckoutModal
          song={checkoutSong}
          user={user}
          token={token}
          integrationStatus={integrationStatus}
          onClose={() => setCheckoutSong(null)}
          onVerifiedPurchase={(songId, reference) => {
            setVerifiedPurchases((prev) => ({ ...prev, [songId]: reference }));
            void refreshCatalog();
          }}
        />
      ) : null}

      {playlistModalSong ? (
        <PlaylistModal
          song={playlistModalSong}
          playlists={playlists}
          onAddToPlaylist={handleAddToPlaylist}
          onCreatePlaylist={async (name, desc, songId) => {
            await handleCreatePlaylist(name, desc, songId);
          }}
          onClose={() => setPlaylistModalSong(null)}
        />
      ) : null}
    </div>
  );
}
