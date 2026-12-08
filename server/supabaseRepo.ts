import type { AudioFormat, Genre, Song } from '../src/types/music.ts';
import { AUTHORIZED_OWNER_EMAIL, isAuthorizedOwnerEmail, isValidGenre } from './store.ts';
import { getSupabaseAdmin } from './supabaseAdmin.ts';

interface SupabaseSongRow {
  id: string;
  title: string;
  artist: string;
  producer: string;
  studio?: string | null;
  genre: string;
  description: string | null;
  release_date: string;
  duration_seconds: number;
  bpm?: number | null;
  musical_key?: string | null;
  audio_url: string;
  audio_format: string;
  artwork_url: string;
  is_free: boolean;
  price_ngn: number;
  published: boolean;
  play_count: number;
  download_count: number;
  owner_email: string;
  created_at: string;
}

function mapSupabaseRowToSong(row: SupabaseSongRow): Song {
  const genre: Genre = isValidGenre(row.genre) ? row.genre : 'Afrobeats';
  const audioFormat: AudioFormat = row.audio_format === 'mp3' ? 'mp3' : 'wav';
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
    audioUrl: row.audio_url,
    audioFormat,
    artworkUrl: row.artwork_url,
    isFree: Boolean(row.is_free),
    priceNgn: Number(row.price_ngn) || 0,
    published: Boolean(row.published),
    playCount: Number(row.play_count) || 0,
    downloadCount: Number(row.download_count) || 0,
    ownerEmail: row.owner_email || AUTHORIZED_OWNER_EMAIL,
    createdAt: row.created_at || new Date().toISOString(),
  };
}

/**
 * Checks public.admin_users in Supabase to verify whether the authenticated user
 * is an active owner (strictly restricted to geecreative246@gmail.com).
 */
export async function checkAdminUserInSupabase(email: string): Promise<{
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
      authorized: true,
      checkedTable: 'public.admin_users',
    };
  }

  const { data, error } = await supabase
    .from('admin_users')
    .select('email, role, is_active')
    .ilike('email', normalized)
    .maybeSingle();

  if (error) {
    return {
      authorized: false,
      checkedTable: 'public.admin_users',
      reason: `Unable to verify public.admin_users (${error.message}). Ensure schema.sql has been applied.`,
    };
  }

  if (!data || data.role !== 'owner' || data.is_active !== true) {
    return {
      authorized: false,
      checkedTable: 'public.admin_users',
      reason: 'Account is not registered as an active owner in public.admin_users.',
    };
  }

  return {
    authorized: true,
    checkedTable: 'public.admin_users',
  };
}

export async function fetchSongsFromSupabase(includeUnpublished: boolean): Promise<Song[] | null> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return null;

  let query = supabase
    .from('songs')
    .select('*')
    .order('created_at', { ascending: false });

  if (!includeUnpublished) {
    query = query.eq('published', true);
  }

  const { data, error } = await query;
  if (error || !Array.isArray(data)) return null;
  return (data as SupabaseSongRow[]).map(mapSupabaseRowToSong);
}

export async function fetchSongByIdFromSupabase(id: string): Promise<Song | null> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return null;

  const { data, error } = await supabase
    .from('songs')
    .select('*')
    .eq('id', id)
    .maybeSingle();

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
      audio_format: song.audioFormat,
      artwork_url: song.artworkUrl,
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

  if (error || !data) {
    throw new Error(error?.message || 'Failed to update song in Supabase public.songs.');
  }

  return mapSupabaseRowToSong(data as SupabaseSongRow);
}

export async function deleteSongFromSupabase(id: string): Promise<boolean> {
  const supabase = getSupabaseAdmin();
  if (!supabase) return false;

  const { error } = await supabase.from('songs').delete().eq('id', id);
  if (error) {
    throw new Error(error.message);
  }
  return true;
}
