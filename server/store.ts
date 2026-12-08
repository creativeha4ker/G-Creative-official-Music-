import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import type { Genre, Playlist, PurchaseRecord, Song } from '../src/types/music';

export const AUTHORIZED_OWNER_EMAIL = 'geecreative246@gmail.com';

export interface StoredUser {
  email: string;
  name: string;
  role: 'owner' | 'listener';
  passwordHash: string; // format: scrypt$<salt>$<hash>
  createdAt: string;
}

export interface AdminUserRecord {
  email: string;
  role: 'owner';
  isActive: boolean;
}

export interface PersistedStore {
  adminUsers: AdminUserRecord[];
  songs: Song[];
  playlists: Playlist[];
  purchases: PurchaseRecord[];
  users: StoredUser[];
  ownerClaimedHash: string | null;
}

const DATA_DIR = path.resolve(process.cwd(), 'server', 'data');
const STORE_PATH = path.join(DATA_DIR, 'store.json');
export const UPLOADS_DIR = path.resolve(process.cwd(), 'server', 'uploads');
export const AUDIO_UPLOADS_DIR = path.join(UPLOADS_DIR, 'audio');
export const ARTWORK_UPLOADS_DIR = path.join(UPLOADS_DIR, 'artwork');

function ensureDirectories() {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  fs.mkdirSync(AUDIO_UPLOADS_DIR, { recursive: true });
  fs.mkdirSync(ARTWORK_UPLOADS_DIR, { recursive: true });
}

const SEED_SONGS: Song[] = [
  {
    id: 'gbest-001',
    title: 'Lagos Gold',
    artist: 'G-Creative',
    producer: 'G-Best Sound',
    studio: 'G-Best Sound',
    genre: 'Afrobeats',
    description:
      'Sun-drenched Lagos brass, warm log-drum bounce, and crystalline studio percussion recorded live at G-Best Sound.',
    releaseDate: '2026-11-18',
    durationSeconds: 36,
    bpm: 108,
    musicalKey: 'G Major',
    audioUrl: '/api/songs/gbest-001/stream',
    audioFormat: 'wav',
    artworkUrl: '/src/assets/images/art_lagos_gold_1796739899272.jpg',
    isFree: true,
    priceNgn: 0,
    published: true,
    playCount: 4820,
    downloadCount: 1290,
    ownerEmail: AUTHORIZED_OWNER_EMAIL,
    createdAt: '2026-11-18T10:00:00.000Z',
  },
  {
    id: 'gbest-002',
    title: 'Midnight in Eko',
    artist: 'G-Creative',
    producer: 'G-Best Sound',
    studio: 'G-Best Sound',
    genre: 'Afro-Soul',
    description:
      'Velvet Rhodes chords layered over deep sub-bass and intimate night-session guitar harmonies from Victoria Island.',
    releaseDate: '2026-11-29',
    durationSeconds: 40,
    bpm: 94,
    musicalKey: 'E Minor',
    audioUrl: '/api/songs/gbest-002/stream',
    audioFormat: 'wav',
    artworkUrl: '/src/assets/images/art_midnight_ekko_1796739899869.jpg',
    isFree: false,
    priceNgn: 1500,
    published: true,
    playCount: 3640,
    downloadCount: 412,
    ownerEmail: AUTHORIZED_OWNER_EMAIL,
    createdAt: '2026-11-29T12:00:00.000Z',
  },
  {
    id: 'gbest-003',
    title: 'Royal Talking Drums',
    artist: 'G-Creative',
    producer: 'G-Best Sound',
    studio: 'G-Best Sound',
    genre: 'Highlife',
    description:
      'Modern West African Highlife groove built around live talking drum call-and-response and shimmering acoustic guitars.',
    releaseDate: '2026-10-12',
    durationSeconds: 34,
    bpm: 114,
    musicalKey: 'A Major',
    audioUrl: '/api/songs/gbest-003/stream',
    audioFormat: 'wav',
    artworkUrl: '/src/assets/images/art_royal_drums_1796739900416.jpg',
    isFree: true,
    priceNgn: 0,
    published: true,
    playCount: 5190,
    downloadCount: 1645,
    ownerEmail: AUTHORIZED_OWNER_EMAIL,
    createdAt: '2026-10-12T09:30:00.000Z',
  },
  {
    id: 'gbest-004',
    title: 'Crown Frequency',
    artist: 'G-Creative',
    producer: 'G-Best Sound',
    studio: 'G-Best Sound',
    genre: 'Amapiano',
    description:
      'Heavy-hitting Afro-house & Amapiano crossover engineered with precision low-end clarity for club and audiophile systems.',
    releaseDate: '2026-12-01',
    durationSeconds: 38,
    bpm: 112,
    musicalKey: 'D Minor',
    audioUrl: '/api/songs/gbest-004/stream',
    audioFormat: 'wav',
    artworkUrl: '/src/assets/images/art_crown_frequency_1796739900128.jpg',
    isFree: false,
    priceNgn: 2000,
    published: true,
    playCount: 6210,
    downloadCount: 688,
    ownerEmail: AUTHORIZED_OWNER_EMAIL,
    createdAt: '2026-12-01T15:00:00.000Z',
  },
  {
    id: 'gbest-005',
    title: 'Sanctuary Dawn',
    artist: 'G-Creative',
    producer: 'G-Best Sound',
    studio: 'G-Best Sound',
    genre: 'Afro-Gospel',
    description:
      'Uplifting morning devotion arranged with lush organ swells, choir pads, and warm West African acoustic percussion.',
    releaseDate: '2026-09-24',
    durationSeconds: 42,
    bpm: 88,
    musicalKey: 'F Major',
    audioUrl: '/api/songs/gbest-005/stream',
    audioFormat: 'wav',
    artworkUrl: '/src/assets/images/art_gospel_dawn_1796739907009.jpg',
    isFree: true,
    priceNgn: 0,
    published: true,
    playCount: 2980,
    downloadCount: 910,
    ownerEmail: AUTHORIZED_OWNER_EMAIL,
    createdAt: '2026-09-24T08:00:00.000Z',
  },
  {
    id: 'gbest-006',
    title: 'G-Best Anthem (Studio Master)',
    artist: 'G-Creative',
    producer: 'G-Best Sound',
    studio: 'G-Best Sound',
    genre: 'Afro-Fusion',
    description:
      'Flagship instrumental showcase from the G-Best Sound console—24-bit warmth, tight transients, and unmistakable groove.',
    releaseDate: '2026-12-05',
    durationSeconds: 36,
    bpm: 106,
    musicalKey: 'A Minor',
    audioUrl: '/api/songs/gbest-006/stream',
    audioFormat: 'wav',
    artworkUrl: '/src/assets/images/hero_gbest_studio_1796739899471.jpg',
    isFree: false,
    priceNgn: 2500,
    published: true,
    playCount: 3890,
    downloadCount: 534,
    ownerEmail: AUTHORIZED_OWNER_EMAIL,
    createdAt: '2026-12-05T18:00:00.000Z',
  },
];

export const DEMO_PRESET_MAP: Record<string, string> = {
  'gbest-001': 'lagos-gold',
  'gbest-002': 'midnight-ekko',
  'gbest-003': 'royal-talking-drums',
  'gbest-004': 'crown-frequency',
  'gbest-005': 'sanctuary-dawn',
  'gbest-006': 'gbest-anthem',
};

const SEED_PLAYLISTS: Playlist[] = [
  {
    id: 'pl-lagos-nights',
    name: 'Lagos After Hours',
    description: 'Smooth Afro-Soul and late-night studio grooves curated by G-Best Sound.',
    songIds: ['gbest-002', 'gbest-004', 'gbest-006'],
    createdAt: '2026-12-02T20:00:00.000Z',
    ownerEmail: 'public@gcreativemusic.com',
  },
  {
    id: 'pl-golden-afro',
    name: 'Golden Afrobeats Essentials',
    description: 'High-energy percussion and flagship G-Creative releases.',
    songIds: ['gbest-001', 'gbest-003', 'gbest-005'],
    createdAt: '2026-12-03T11:00:00.000Z',
    ownerEmail: 'public@gcreativemusic.com',
  },
];

const DEFAULT_ADMIN_USERS: AdminUserRecord[] = [
  {
    email: AUTHORIZED_OWNER_EMAIL,
    role: 'owner',
    isActive: true,
  },
];

export function loadStore(): PersistedStore {
  ensureDirectories();
  if (!fs.existsSync(STORE_PATH)) {
    const initial: PersistedStore = {
      adminUsers: DEFAULT_ADMIN_USERS,
      songs: SEED_SONGS,
      playlists: SEED_PLAYLISTS,
      purchases: [],
      users: [],
      ownerClaimedHash: null,
    };
    fs.writeFileSync(STORE_PATH, JSON.stringify(initial, null, 2), 'utf-8');
    return initial;
  }

  try {
    const raw = fs.readFileSync(STORE_PATH, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<PersistedStore>;
    return {
      adminUsers:
        Array.isArray(parsed.adminUsers) && parsed.adminUsers.length > 0
          ? parsed.adminUsers
          : DEFAULT_ADMIN_USERS,
      songs: Array.isArray(parsed.songs) && parsed.songs.length > 0 ? parsed.songs : SEED_SONGS,
      playlists: Array.isArray(parsed.playlists) ? parsed.playlists : SEED_PLAYLISTS,
      purchases: Array.isArray(parsed.purchases) ? parsed.purchases : [],
      users: Array.isArray(parsed.users) ? parsed.users : [],
      ownerClaimedHash: typeof parsed.ownerClaimedHash === 'string' ? parsed.ownerClaimedHash : null,
    };
  } catch {
    return {
      adminUsers: DEFAULT_ADMIN_USERS,
      songs: SEED_SONGS,
      playlists: SEED_PLAYLISTS,
      purchases: [],
      users: [],
      ownerClaimedHash: null,
    };
  }
}

export function saveStore(store: PersistedStore): void {
  ensureDirectories();
  fs.writeFileSync(STORE_PATH, JSON.stringify(store, null, 2), 'utf-8');
}

export function hashPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt$${salt}$${derived}`;
}

export function verifyPassword(password: string, storedHash: string): boolean {
  const parts = storedHash.split('$');
  if (parts.length !== 3 || parts[0] !== 'scrypt') return false;
  const [, salt, originalHex] = parts;
  const derived = crypto.scryptSync(password, salt, 64);
  const original = Buffer.from(originalHex, 'hex');
  if (derived.length !== original.length) return false;
  return crypto.timingSafeEqual(derived, original);
}

export function isValidGenre(value: string): value is Genre {
  return ['Afrobeats', 'Afro-Soul', 'Amapiano', 'Highlife', 'Afro-Gospel', 'Afro-Fusion'].includes(value);
}

export function isAuthorizedOwnerEmail(email: string | undefined | null): boolean {
  return typeof email === 'string' && email.trim().toLowerCase() === AUTHORIZED_OWNER_EMAIL;
}
