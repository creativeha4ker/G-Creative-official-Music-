export type AudioFormat = 'mp3' | 'wav';

export type Genre =
  | 'Afrobeats'
  | 'Afro-Soul'
  | 'Amapiano'
  | 'Highlife'
  | 'Afro-Gospel'
  | 'Afro-Fusion';

export interface Song {
  id: string;
  title: string;
  artist: string;
  producer: string;
  studio: string;
  genre: Genre;
  description: string;
  releaseDate: string;
  durationSeconds: number;
  bpm: number;
  musicalKey: string;
  audioUrl: string;
  audioFormat: AudioFormat;
  artworkUrl: string;
  isFree: boolean;
  priceNgn: number;
  published: boolean;
  playCount: number;
  downloadCount: number;
  ownerEmail: string;
  createdAt: string;
}

export interface Playlist {
  id: string;
  name: string;
  description: string;
  songIds: string[];
  createdAt: string;
  ownerEmail: string;
}

export interface PurchaseRecord {
  id: string;
  songId: string;
  songTitle: string;
  buyerEmail: string;
  reference: string;
  amountNgn: number;
  currency: 'NGN';
  status: 'pending' | 'verified' | 'failed';
  createdAt: string;
  verifiedAt?: string;
}

export interface AuthUser {
  email: string;
  name: string;
  role: 'owner' | 'listener';
  provider: 'local' | 'supabase';
}

export interface IntegrationStatus {
  supabaseConfigured: boolean;
  paystackConfigured: boolean;
  paystackPublicKey: string | null;
  authorizedOwnerEmail: string;
  ownerClaimed: boolean;
  ownerEnvOverride: boolean;
}

export interface AdminAnalytics {
  totalSongs: number;
  publishedSongs: number;
  draftSongs: number;
  totalStreams: number;
  totalDownloads: number;
  verifiedPurchasesCount: number;
  totalRevenueNgn: number;
  recentPurchases: PurchaseRecord[];
}
