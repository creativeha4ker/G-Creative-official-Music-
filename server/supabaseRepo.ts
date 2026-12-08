import type { AudioFormat, Genre, Playlist, PurchaseRecord, Song } from '../src/types/music.ts';
import { AUTHORIZED_OWNER_EMAIL, isAuthorizedOwnerEmail, isValidGenre } from './store.ts';
import { getSupabaseAdmin } from './supabaseAdmin.ts';

interface SupabaseSongRow {
  id: string;
  title: string;
  artist: string;
  genre: string;
  published: boolean;
  description?: string | null;
  producer?: string | null;
  studio?: string | null;
  release_date?: string | null;
  duration_seconds?: number | null;
  bpm?: number | null;
  musical_key?: string | null;
  audio_url?: string | null;
  audio_path?: string | null;
  audio_format?: string | null;
  artwork_url?: string | null;
  cover_path?: string | null;
  is_free?: boolean | null;
  price_ngn?: number | null;
  play_count?: number | null;
  download_count?: number | null;
  owner_email?: string | null;
  created_at?: string | null;
}

function legacyStorageUrl(value: string | null | undefined, bucket: string): string {
  if (!value) return '';
  if (/^https?:\/\//i.test(value) || value.startsWith('local-audio:') || value.startsWith('storage://')) {
    return value;
  }
  return `storage://${bucket}/${value.replace(/^\/+/, '')}`;
}

function mapSupabaseRowToSong(row: SupabaseSongRow): Song {
  const genre: Genre = isValidGenre(row.genre) ? row.genre : 'Afrobeats';
  const audioFormat: AudioFormat = row.audio_format === 'mp3' ? 'mp3' : 'wav';
  const audioUrl = row.audio_url || legacyStorageUrl(row.audio_path, 'music');
  const artworkValue = row.artwork_url || row.cover_path || '';
  const artworkUrl =
    artworkValue && !/^https?:\/\//i.test(artworkValue) && !artworkValue.startsWith('/')
      ? getSupabaseAdmin()?.storage.from('music').getPublicUrl(artworkValue).data.publicUrl || artworkValue
      : artworkValue;

  return {
    id: row.id,
    title: row.title,
    artist: row.artist || 'G-Creative',
    producer: row.producer || 'G-Best Sound',
    studio: row.studio || 'G-Best Sound',
    genre,
    description: row.description || '',
    releaseDate: row.release_date || new Date().toISOString().slice(0, 10),
    durationSeconds: Number(row.duration_seconds) || 180,
    bpm: Number(row.bpm) || 108,
    musicalKey: row.musical_key || 'G Major',
    audioUrl,
    audioFormat,
    artworkUrl,
    isFree: row.is_free ?? true,
    priceNgn: Number(row.price_ngn) || 0,
    published: Boolean(row.published),
    playCount: Number(row.play_count) || 0,
    downloadCount: Number(row.download_count) || 0,
    ownerEmail: row.owner_email || AUTHORIZED_OWNER_EMAIL,
    createdAt: row.created_at || new Date().toISOString(),
  };
}

export async function checkAdminUserInSupabase(email: string, userId?: string): Promise<{
  authorized: boolean;
  checkedTable: 'public.admin_users';
  reason?: string;
}> {
  const normalized = email.trim().toLowerCase();
  if (!isAuthorizedOwnerEmail(normalized)) {
    return {
      authorized: false,
      checkedTable: 'public.admin_users',
      reason: `Only ${AUTHORIZED_OWNER_EMAIL} is permitted as owner.`,
    };
  }

  const supabase = getSupabaseAdmin();
  if (!supabase) {
    return {
      authorized: false,
      checkedTable: 'public.admin_users',
      reason: 'Supabase server credentials are not configured.',
    };
  }

  const { data, error } = await supabase
    .from('admin_users')
    .select('email, role, is_active, user_id')
    .ilike('email', normalized)
    .maybeSingle();

  if (error) {
    return {
      authorized: false,
      checkedTable: 'public.admin_users',
      reason: `Unable to verify public.admin_users (${error.message}). Apply the Supabase alignment migration.`,
    };
  }

  if (!data || data.role !== 'owner' || data.is_active !== true || (userId && data.user_id !== userId)) {
    return {
      authorized: false,
      checkedTable: 'public.admin_users',
      reason: 'Account is not registered as an active owner in public.admin_users.',
    };
  }

  return { authorized: true, checkedTable: 'public.admin_users' };
}

export async function fetchSongsFromSupabase(includeUnpublished: boolean): Promise<Song[] | null> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return null;

  let query = supabase.from('songs').select('*').order('created_at', { ascending: false });
  if (!includeUnpublished) query = query.eq('published', true);

  const { data, error } = await query;
  if (error || !Array.isArray(data)) return null;
  return (data as SupabaseSongRow[]).map(mapSupabaseRowToSong);
}

export async function fetchSongByIdFromSupabase(id: string): Promise<Song | null> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return null;

  const { data, error } = await supabase.from('songs').select('*').eq('id', id).maybeSingle();
  if (error || !data) return null;
  return mapSupabaseRowToSong(data as SupabaseSongRow);
}

export async function insertSongIntoSupabase(song: Omit<Song, 'id' | 'createdAt'>): Promise<Song | null> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return null;

  const { data, error } = await supabase
    .from('songs')
    .insert({
      title: song.title,
      artist: song.artist,
      producer: song.producer,
      studio: song.studio,
      genre: song.genre,
      description: song.description,
      release_date: song.releaseDate,
      duration_seconds: song.durationSeconds,
      bpm: song.bpm,
      musical_key: song.musicalKey,
      audio_url: song.audioUrl,
      audio_path: song.audioUrl,
      audio_format: song.audioFormat,
      artwork_url: song.artworkUrl,
      cover_path: song.artworkUrl,
      is_free: song.isFree,
      price_ngn: song.priceNgn,
      published: song.published,
      play_count: 0,
      download_count: 0,
      owner_email: AUTHORIZED_OWNER_EMAIL,
    })
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(error?.message || 'Failed to insert song into Supabase public.songs table.');
  }
  return mapSupabaseRowToSong(data as SupabaseSongRow);
}

export async function updateSongInSupabase(
  id: string,
  updates: Partial<{
    title: string;
    artist: string;
    genre: Genre;
    description: string;
    releaseDate: string;
    bpm: number;
    musicalKey: string;
    isFree: boolean;
    priceNgn: number;
    published: boolean;
    playCount: number;
    downloadCount: number;
  }>
): Promise<Song | null> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return null;

  const dbPayload: Record<string, unknown> = { updated_at: new Date().toISOString() };
  if (updates.title !== undefined) dbPayload.title = updates.title;
  if (updates.artist !== undefined) dbPayload.artist = updates.artist;
  if (updates.genre !== undefined) dbPayload.genre = updates.genre;
  if (updates.description !== undefined) dbPayload.description = updates.description;
  if (updates.releaseDate !== undefined) dbPayload.release_date = updates.releaseDate;
  if (updates.bpm !== undefined) dbPayload.bpm = updates.bpm;
  if (updates.musicalKey !== undefined) dbPayload.musical_key = updates.musicalKey;
  if (updates.isFree !== undefined) dbPayload.is_free = updates.isFree;
  if (updates.priceNgn !== undefined) dbPayload.price_ngn = updates.priceNgn;
  if (updates.published !== undefined) dbPayload.published = updates.published;
  if (updates.playCount !== undefined) dbPayload.play_count = updates.playCount;
  if (updates.downloadCount !== undefined) dbPayload.download_count = updates.downloadCount;

  const { data, error } = await supabase
    .from('songs')
    .update(dbPayload)
    .eq('id', id)
    .select('*')
    .single();

  if (error || !data) throw new Error(error?.message || 'Failed to update song in Supabase public.songs.');
  return mapSupabaseRowToSong(data as SupabaseSongRow);
}

export async function deleteSongFromSupabase(id: string): Promise<boolean> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return false;

  const { error } = await supabase.from('songs').delete().eq('id', id);
  if (error) throw new Error(error.message);
  return true;
}


interface SupabasePlaylistRow {
  id: string;
  name: string;
  description: string | null;
  owner_email: string | null;
  is_public: boolean;
  created_at: string;
  playlist_songs?: Array<{ song_id: string; position: number }>;
}

function mapPlaylistRow(row: SupabasePlaylistRow): Playlist {
  return {
    id: row.id,
    name: row.name,
    description: row.description || '',
    songIds: (row.playlist_songs || [])
      .sort((a, b) => a.position - b.position)
      .map((item) => item.song_id),
    createdAt: row.created_at,
    ownerEmail: row.owner_email || '',
  };
}

export async function fetchPlaylistsFromSupabase(email?: string): Promise<Playlist[] | null> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return null;
  let query = supabase
    .from('playlists')
    .select('id,name,description,owner_email,is_public,created_at,playlist_songs(song_id,position)')
    .order('created_at', { ascending: false });
  if (email) {
    query = query.or(`is_public.eq.true,owner_email.eq.${email.toLowerCase()}`);
  } else {
    query = query.eq('is_public', true);
  }
  const { data, error } = await query;
  if (error || !Array.isArray(data)) throw new Error(error?.message || 'Unable to load playlists.');
  return (data as SupabasePlaylistRow[]).map(mapPlaylistRow);
}

export async function createPlaylistInSupabase(input: {
  name: string;
  description: string;
  songIds: string[];
  ownerEmail: string;
  isPublic: boolean;
}): Promise<Playlist> {
  const supabase = getSupabaseAdmin();
  if (!supabase) throw new Error('Supabase is not configured.');
  const { data, error } = await supabase
    .from('playlists')
    .insert({
      name: input.name,
      description: input.description,
      owner_email: input.ownerEmail.toLowerCase(),
      is_public: input.isPublic,
      user_id: null,
    })
    .select('id,name,description,owner_email,is_public,created_at')
    .single();
  if (error || !data) throw new Error(error?.message || 'Unable to create playlist.');
  if (input.songIds.length) {
    const { error: songsError } = await supabase.from('playlist_songs').insert(
      input.songIds.map((songId, position) => ({ playlist_id: data.id, song_id: songId, position }))
    );
    if (songsError) {
      await supabase.from('playlists').delete().eq('id', data.id);
      throw new Error(songsError.message);
    }
  }
  return {
    id: data.id,
    name: data.name,
    description: data.description || '',
    songIds: input.songIds,
    createdAt: data.created_at,
    ownerEmail: data.owner_email || '',
  };
}

export async function updatePlaylistInSupabase(
  id: string,
  ownerEmail: string,
  updates: { name?: string; addSongId?: string; removeSongId?: string }
): Promise<Playlist | null> {
  const supabase = getSupabaseAdmin();
  if (!supabase) throw new Error('Supabase is not configured.');
  const { data: existing, error: fetchError } = await supabase
    .from('playlists')
    .select('id,name,description,owner_email,is_public,created_at,playlist_songs(song_id,position)')
    .eq('id', id)
    .maybeSingle();
  if (fetchError) throw new Error(fetchError.message);
  if (!existing || (!existing.is_public && existing.owner_email?.toLowerCase() !== ownerEmail.toLowerCase())) {
    return null;
  }
  if (existing.is_public) throw new Error('Public curated playlists are read-only.');
  if (updates.name !== undefined) {
    const { error } = await supabase.from('playlists').update({ name: updates.name }).eq('id', id);
    if (error) throw new Error(error.message);
  }
  if (updates.removeSongId) {
    const { error } = await supabase.from('playlist_songs').delete()
      .eq('playlist_id', id).eq('song_id', updates.removeSongId);
    if (error) throw new Error(error.message);
  }
  if (updates.addSongId) {
    const { data: maxRows } = await supabase.from('playlist_songs')
      .select('position').eq('playlist_id', id).order('position', { ascending: false }).limit(1);
    const position = (maxRows?.[0]?.position ?? -1) + 1;
    const { error } = await supabase.from('playlist_songs')
      .upsert({ playlist_id: id, song_id: updates.addSongId, position }, { onConflict: 'playlist_id,song_id' });
    if (error) throw new Error(error.message);
  }
  const { data, error } = await supabase
    .from('playlists')
    .select('id,name,description,owner_email,is_public,created_at,playlist_songs(song_id,position)')
    .eq('id', id)
    .single();
  if (error || !data) throw new Error(error?.message || 'Unable to reload playlist.');
  return mapPlaylistRow(data as SupabasePlaylistRow);
}

interface SupabasePurchaseRow {
  id: string;
  song_id: string;
  song_title: string;
  buyer_email: string;
  paystack_reference: string;
  amount_ngn: number;
  currency: 'NGN';
  status: 'pending' | 'verified' | 'failed';
  created_at: string;
  verified_at: string | null;
}

function mapPurchaseRow(row: SupabasePurchaseRow): PurchaseRecord {
  return {
    id: row.id,
    songId: row.song_id,
    songTitle: row.song_title || '',
    buyerEmail: row.buyer_email,
    reference: row.paystack_reference,
    amountNgn: Number(row.amount_ngn),
    currency: 'NGN',
    status: row.status,
    createdAt: row.created_at,
    ...(row.verified_at ? { verifiedAt: row.verified_at } : {}),
  };
}

export async function upsertPurchaseInSupabase(purchase: PurchaseRecord): Promise<PurchaseRecord> {
  const supabase = getSupabaseAdmin();
  if (!supabase) throw new Error('Supabase is not configured.');
  const { data, error } = await supabase.from('purchases').upsert({
    song_id: purchase.songId,
    song_title: purchase.songTitle,
    buyer_email: purchase.buyerEmail.toLowerCase(),
    paystack_reference: purchase.reference,
    amount_ngn: purchase.amountNgn,
    currency: 'NGN',
    status: purchase.status,
    verified_at: purchase.verifiedAt || null,
  }, { onConflict: 'paystack_reference' })
    .select('id,song_id,song_title,buyer_email,paystack_reference,amount_ngn,currency,status,created_at,verified_at')
    .single();
  if (error || !data) throw new Error(error?.message || 'Unable to save purchase.');
  return mapPurchaseRow(data as SupabasePurchaseRow);
}

export async function fetchPurchaseByReferenceFromSupabase(reference: string): Promise<PurchaseRecord | null> {
  const supabase = getSupabaseAdmin();
  if (!supabase) throw new Error('Supabase is not configured.');
  const { data, error } = await supabase.from('purchases')
    .select('id,song_id,song_title,buyer_email,paystack_reference,amount_ngn,currency,status,created_at,verified_at')
    .eq('paystack_reference', reference).maybeSingle();
  if (error) throw new Error(error.message);
  return data ? mapPurchaseRow(data as SupabasePurchaseRow) : null;
}

export async function fetchPurchasesFromSupabase(limit = 20): Promise<PurchaseRecord[]> {
  const supabase = getSupabaseAdmin();
  if (!supabase) throw new Error('Supabase is not configured.');
  const { data, error } = await supabase.from('purchases')
    .select('id,song_id,song_title,buyer_email,paystack_reference,amount_ngn,currency,status,created_at,verified_at')
    .order('created_at', { ascending: false }).limit(limit);
  if (error) throw new Error(error.message);
  return (data || []).map((row) => mapPurchaseRow(row as SupabasePurchaseRow));
}

export async function hasVerifiedPurchaseInSupabase(
  songId: string,
  buyerEmail?: string,
  reference?: string
): Promise<boolean> {
  const supabase = getSupabaseAdmin();
  if (!supabase) throw new Error('Supabase is not configured.');
  let query = supabase.from('purchases').select('id').eq('song_id', songId).eq('status', 'verified');
  if (reference) query = query.eq('paystack_reference', reference);
  else if (buyerEmail) query = query.ilike('buyer_email', buyerEmail);
  else return false;
  const { data, error } = await query.limit(1);
  if (error) throw new Error(error.message);
  return Boolean(data?.length);
}
