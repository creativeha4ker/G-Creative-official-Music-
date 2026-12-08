import type {
  AdminAnalytics,
  AuthUser,
  IntegrationStatus,
  Playlist,
  PurchaseRecord,
  Song,
} from '../types/music';

export const AUTHORIZED_OWNER_EMAIL = 'geecreative246@gmail.com';

async function parseJson<T>(res: Response): Promise<T> {
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error((data as { error?: string }).error || `Request failed (${res.status})`) as Error & {
      code?: string;
      status?: number;
    };
    err.code = (data as { code?: string }).code;
    err.status = res.status;
    throw err;
  }
  return data as T;
}

function authHeaders(token: string | null): HeadersInit {
  return token ? { Authorization: `Bearer ${token}` } : {};
}

export async function fetchIntegrationStatus(): Promise<IntegrationStatus> {
  const res = await fetch('/api/integrations/status');
  return parseJson<IntegrationStatus>(res);
}

export async function fetchSongs(token: string | null, includeAll = false): Promise<Song[]> {
  const url = includeAll ? '/api/songs?all=true' : '/api/songs';
  const res = await fetch(url, { headers: authHeaders(token) });
  const data = await parseJson<{ songs: Song[] }>(res);
  return data.songs;
}

export async function recordPlay(songId: string): Promise<void> {
  await fetch(`/api/songs/${encodeURIComponent(songId)}/play`, { method: 'POST' });
}

export async function loginLocal(
  email: string,
  password: string
): Promise<{ user: AuthUser; token: string }> {
  const res = await fetch('/api/auth/login', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  return parseJson<{ user: AuthUser; token: string }>(res);
}

export async function registerLocal(
  email: string,
  name: string,
  password: string
): Promise<{ user: AuthUser; token: string }> {
  const res = await fetch('/api/auth/register', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, name, password }),
  });
  return parseJson<{ user: AuthUser; token: string }>(res);
}

export async function claimOwnerAccess(
  email: string,
  password: string
): Promise<{ user: AuthUser; token: string }> {
  const res = await fetch('/api/auth/owner-claim', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, password }),
  });
  return parseJson<{ user: AuthUser; token: string }>(res);
}

export async function fetchPlaylists(token: string | null): Promise<Playlist[]> {
  const res = await fetch('/api/playlists', { headers: authHeaders(token) });
  const data = await parseJson<{ playlists: Playlist[] }>(res);
  return data.playlists;
}

export async function createPlaylist(
  token: string | null,
  name: string,
  description: string,
  songIds: string[] = []
): Promise<Playlist> {
  const res = await fetch('/api/playlists', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders(token) },
    body: JSON.stringify({ name, description, songIds }),
  });
  const data = await parseJson<{ playlist: Playlist }>(res);
  return data.playlist;
}

export async function updatePlaylistSong(
  token: string | null,
  playlistId: string,
  payload: { addSongId?: string; removeSongId?: string; name?: string }
): Promise<Playlist> {
  const res = await fetch(`/api/playlists/${encodeURIComponent(playlistId)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', ...authHeaders(token) },
    body: JSON.stringify(payload),
  });
  const data = await parseJson<{ playlist: Playlist }>(res);
  return data.playlist;
}

export async function verifyAdminAuthorization(
  token: string
): Promise<{ authorized: boolean; checkedTable: string; user: AuthUser }> {
  const res = await fetch('/api/auth/admin-check', { headers: authHeaders(token) });
  return parseJson<{ authorized: boolean; checkedTable: string; user: AuthUser }>(res);
}

export async function uploadSongAdmin(token: string, formData: FormData): Promise<Song> {
  const res = await fetch('/api/songs', {
    method: 'POST',
    headers: authHeaders(token),
    body: formData,
  });
  const data = await parseJson<{ song: Song }>(res);
  return data.song;
}

export async function updateSongAdmin(
  token: string,
  songId: string,
  updates: Partial<
    Pick<
      Song,
      | 'published'
      | 'isFree'
      | 'priceNgn'
      | 'title'
      | 'artist'
      | 'description'
      | 'genre'
      | 'releaseDate'
      | 'bpm'
      | 'musicalKey'
    >
  >
): Promise<Song> {
  const res = await fetch(`/api/songs/${encodeURIComponent(songId)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json', ...authHeaders(token) },
    body: JSON.stringify(updates),
  });
  const data = await parseJson<{ song: Song }>(res);
  return data.song;
}

export async function deleteSongAdmin(token: string, songId: string): Promise<void> {
  const res = await fetch(`/api/songs/${encodeURIComponent(songId)}`, {
    method: 'DELETE',
    headers: authHeaders(token),
  });
  await parseJson<{ deletedId: string }>(res);
}

export async function fetchAdminAnalytics(token: string): Promise<AdminAnalytics> {
  const res = await fetch('/api/admin/analytics', { headers: authHeaders(token) });
  return parseJson<AdminAnalytics>(res);
}

export async function initializePaystackPayment(
  token: string | null,
  songId: string,
  email: string
): Promise<{ authorizationUrl: string; accessCode: string; reference: string; amountNgn: number }> {
  const res = await fetch('/api/payments/initialize', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...authHeaders(token) },
    body: JSON.stringify({ songId, email }),
  });
  return parseJson(res);
}

export async function verifyPaystackPayment(
  reference: string,
  songId: string
): Promise<{ verified: boolean; purchase: PurchaseRecord }> {
  const res = await fetch('/api/payments/verify', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ reference, songId }),
  });
  return parseJson(res);
}

export function formatNaira(amount: number): string {
  return `₦${amount.toLocaleString('en-NG')}`;
}

export function formatDuration(seconds: number): string {
  const mins = Math.floor(seconds / 60);
  const secs = Math.floor(seconds % 60);
  return `${mins}:${secs.toString().padStart(2, '0')}`;
}
