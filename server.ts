import 'dotenv/config';
import crypto from 'crypto';
import express, { type NextFunction, type Request, type Response } from 'express';
import fs from 'fs';
import multer from 'multer';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { getDemoWavBuffer } from './server/audioSynth.ts';
import {
  ARTWORK_UPLOADS_DIR,
  AUDIO_UPLOADS_DIR,
  AUTHORIZED_OWNER_EMAIL,
  DEMO_PRESET_MAP,
  hashPassword,
  isAuthorizedOwnerEmail,
  isValidGenre,
  loadStore,
  saveStore,
  verifyPassword,
} from './server/store.ts';
import { getSupabaseAdmin, isSupabaseServerConfigured } from './server/supabaseAdmin.ts';
import {
  checkAdminUserInSupabase,
  deleteSongFromSupabase,
  fetchSongByIdFromSupabase,
  fetchSongsFromSupabase,
  insertSongIntoSupabase,
  updateSongInSupabase,
  fetchPlaylistsFromSupabase,
  createPlaylistInSupabase,
  updatePlaylistInSupabase,
  upsertPurchaseInSupabase,
  fetchPurchaseByReferenceFromSupabase,
  fetchPurchasesFromSupabase,
  hasVerifiedPurchaseInSupabase,
} from './server/supabaseRepo.ts';
import type { AudioFormat, AuthUser, PurchaseRecord, Song } from './src/types/music.ts';

const PORT = Number(process.env.PORT || 3000);
const SESSION_SECRET = process.env.SESSION_SECRET?.trim() || crypto.randomBytes(32).toString('hex');

function isHostedProduction(): boolean {
  return process.env.NODE_ENV === 'production' || Boolean(process.env.K_SERVICE);
}

interface AuthenticatedRequest extends Request {
  authUser?: AuthUser;
}

// HMAC-SHA256 stateless Bearer token helpers
function signLocalToken(user: AuthUser): string {
  const payload = {
    email: user.email,
    name: user.name,
    role: user.role,
    exp: Date.now() + 1000 * 60 * 60 * 24 * 7, // 7 days
  };
  const encoded = Buffer.from(JSON.stringify(payload), 'utf-8').toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  return `${encoded}.${sig}`;
}

function verifyLocalToken(token: string): AuthUser | null {
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [encoded, sig] = parts;
  const expectedSig = crypto.createHmac('sha256', SESSION_SECRET).update(encoded).digest('base64url');
  const a = Buffer.from(sig);
  const b = Buffer.from(expectedSig);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;

  try {
    const parsed = JSON.parse(Buffer.from(encoded, 'base64url').toString('utf-8')) as {
      email: string;
      name: string;
      role: 'owner' | 'listener';
      exp: number;
    };
    if (!parsed.exp || Date.now() > parsed.exp) return null;
    const store = loadStore();
    const isAdminListed = store.adminUsers.some(
      (au) => au.email.toLowerCase() === parsed.email.toLowerCase() && au.role === 'owner' && au.isActive
    );
    const isOwner = isAuthorizedOwnerEmail(parsed.email) && isAdminListed;
    return {
      email: parsed.email,
      name: parsed.name || parsed.email.split('@')[0],
      role: isOwner ? 'owner' : 'listener',
      provider: 'local',
    };
  } catch {
    return null;
  }
}

async function resolveAuthUser(req: Request): Promise<AuthUser | null> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) return null;
  const token = authHeader.slice(7).trim();
  if (!token) return null;

  // 1. Try local HMAC token first
  const localUser = verifyLocalToken(token);
  // When Supabase is configured, accept only a verified Supabase Auth JWT.
  // Local preview tokens remain available only for standalone/local deployments.
  if (localUser && !isSupabaseServerConfigured()) return localUser;

  // 2. Try Supabase JWT verification + public.admin_users table check when configured
  const supabase = getSupabaseAdmin();
  if (supabase) {
    try {
      const { data, error } = await supabase.auth.getUser(token);
      if (!error && data.user?.email) {
        const email = data.user.email.trim().toLowerCase();
        const adminCheck = await checkAdminUserInSupabase(email, data.user.id);
        return {
          email,
          name:
            (typeof data.user.user_metadata?.full_name === 'string' && data.user.user_metadata.full_name) ||
            (adminCheck.authorized ? 'G-Creative' : email.split('@')[0]),
          role: adminCheck.authorized ? 'owner' : 'listener',
          provider: 'supabase',
        };
      }
    } catch {
      return null;
    }
  }

  return null;
}

async function attachOptionalAuth(req: AuthenticatedRequest, _res: Response, next: NextFunction) {
  req.authUser = (await resolveAuthUser(req)) ?? undefined;
  next();
}

async function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  const user = await resolveAuthUser(req);
  if (!user) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  req.authUser = user;
  next();
}

async function requireAuthorizedOwner(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  // Cloud Run must never silently use the ephemeral local JSON/filesystem store for owner operations.
  if (isHostedProduction() && !isSupabaseServerConfigured()) {
    res.status(503).json({
      error: 'Supabase server persistence is not configured for this deployment. Add SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY to Google AI Studio / Cloud Run secrets, then republish.',
      code: 'SUPABASE_SERVER_NOT_CONFIGURED',
    });
    return;
  }

  const user = await resolveAuthUser(req);
  if (!user) {
    res.status(401).json({ error: 'Owner authentication required.' });
    return;
  }
  if (!isAuthorizedOwnerEmail(user.email) || user.role !== 'owner') {
    res.status(403).json({
      error: `Access denied. Only the authorized owner (${AUTHORIZED_OWNER_EMAIL}) verified in public.admin_users can manage or upload music.`,
    });
    return;
  }

  // Re-verify against public.admin_users when Supabase is connected
  if (isSupabaseServerConfigured()) {
    const adminCheck = await checkAdminUserInSupabase(user.email);
    if (!adminCheck.authorized) {
      res.status(403).json({
        error: adminCheck.reason || 'Owner record not active in public.admin_users.',
      });
      return;
    }
  }

  req.authUser = user;
  next();
}

function safeResolveWithin(baseDir: string, fileName: string): string | null {
  const cleaned = path.basename(fileName);
  const resolved = path.resolve(baseDir, cleaned);
  if (!resolved.startsWith(baseDir + path.sep)) {
    return null;
  }
  return resolved;
}

function sanitizeDownloadFilename(title: string, format: AudioFormat): string {
  const base = title
    .replace(/[^a-zA-Z0-9\s-_]/g, '')
    .trim()
    .replace(/\s+/g, '_');
  return `${base || 'G-Creative_Track'}.${format}`;
}

function validateEmail(email: unknown): email is string {
  return typeof email === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim());
}

async function getCatalogSongs(includeUnpublished: boolean): Promise<Song[]> {
  if (isSupabaseServerConfigured()) {
    const remoteSongs = await fetchSongsFromSupabase(includeUnpublished);
    if (remoteSongs) return remoteSongs;
  }
  const store = loadStore();
  return includeUnpublished ? store.songs : store.songs.filter((s) => s.published);
}

async function getSongById(id: string): Promise<Song | null> {
  if (isSupabaseServerConfigured()) {
    const remote = await fetchSongByIdFromSupabase(id);
    if (remote) return remote;
  }
  const store = loadStore();
  return store.songs.find((s) => s.id === id) ?? null;
}

const upload = multer({
  storage: multer.memoryStorage(),
  limits: {
    fileSize: 50 * 1024 * 1024, // 50 MB max per file
  },
});

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '2mb' }));

  // Serve locally uploaded artwork files safely (with path confinement)
  app.get('/api/media/artwork/:filename', (req, res) => {
    const target = safeResolveWithin(ARTWORK_UPLOADS_DIR, req.params.filename);
    if (!target || !fs.existsSync(target)) {
      res.status(404).json({ error: 'Artwork not found' });
      return;
    }
    res.sendFile(target);
  });

  // Integration readiness & owner claim status (never exposes secret keys)
  app.get('/api/integrations/status', (_req, res) => {
    const store = loadStore();
    const paystackSecret = process.env.PAYSTACK_SECRET_KEY?.trim();
    const paystackPublic = process.env.VITE_PAYSTACK_PUBLIC_KEY?.trim() || null;
    const ownerEnvOverride = Boolean(process.env.OWNER_ADMIN_PASSWORD?.trim());

    const supabaseServerConfigured = isSupabaseServerConfigured();
    const supabaseClientConfigured = Boolean(
      process.env.VITE_SUPABASE_URL?.trim() && process.env.VITE_SUPABASE_ANON_KEY?.trim()
    );
    const missingSupabaseVariables = [
      ...(!process.env.SUPABASE_URL?.trim() ? ['SUPABASE_URL'] : []),
      ...(!process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() ? ['SUPABASE_SERVICE_ROLE_KEY'] : []),
      ...(!process.env.VITE_SUPABASE_URL?.trim() ? ['VITE_SUPABASE_URL'] : []),
      ...(!process.env.VITE_SUPABASE_ANON_KEY?.trim() ? ['VITE_SUPABASE_ANON_KEY'] : []),
    ];

    res.json({
      supabaseConfigured: supabaseServerConfigured && supabaseClientConfigured,
      supabaseServerConfigured,
      supabaseClientConfigured,
      missingSupabaseVariables,
      paystackConfigured: Boolean(paystackSecret && paystackPublic),
      paystackPublicKey: paystackPublic,
      authorizedOwnerEmail: AUTHORIZED_OWNER_EMAIL,
      ownerClaimed: Boolean(store.ownerClaimedHash) || ownerEnvOverride,
      ownerEnvOverride,
    });
  });

  // --- AUTH ROUTES ---
  app.get('/api/auth/me', requireAuth, (req: AuthenticatedRequest, res) => {
    res.json({ user: req.authUser });
  });

  // Explicit admin authorization check against public.admin_users + geecreative246@gmail.com
  app.get('/api/auth/admin-check', requireAuth, async (req: AuthenticatedRequest, res) => {
    const user = req.authUser!;
    if (!isAuthorizedOwnerEmail(user.email)) {
      res.status(403).json({
        authorized: false,
        checkedTable: 'public.admin_users',
        error: `Access denied. Only ${AUTHORIZED_OWNER_EMAIL} is authorized to access /admin.`,
      });
      return;
    }

    if (isSupabaseServerConfigured()) {
      const check = await checkAdminUserInSupabase(user.email);
      if (!check.authorized) {
        res.status(403).json({
          authorized: false,
          checkedTable: check.checkedTable,
          error: check.reason || 'Not authorized in public.admin_users.',
        });
        return;
      }
      res.json({
        authorized: true,
        checkedTable: check.checkedTable,
        user: { ...user, role: 'owner' },
      });
      return;
    }

    const store = loadStore();
    const activeAdmin = store.adminUsers.find(
      (au) => au.email.toLowerCase() === user.email.toLowerCase() && au.role === 'owner' && au.isActive
    );
    if (!activeAdmin) {
      res.status(403).json({
        authorized: false,
        checkedTable: 'public.admin_users',
        error: 'Account is not an active owner in admin_users.',
      });
      return;
    }

    res.json({
      authorized: true,
      checkedTable: 'public.admin_users',
      user: { ...user, role: 'owner' },
    });
  });

  // First-run owner claim for geecreative246@gmail.com (only when OWNER_ADMIN_PASSWORD is unset & unclaimed)
  app.post('/api/auth/owner-claim', (req, res) => {
    const { email, password } = req.body ?? {};
    if (!validateEmail(email) || !isAuthorizedOwnerEmail(email)) {
      res.status(403).json({ error: `Only ${AUTHORIZED_OWNER_EMAIL} may claim owner access.` });
      return;
    }
    if (process.env.OWNER_ADMIN_PASSWORD?.trim()) {
      res.status(409).json({ error: 'Owner password is already configured via server environment.' });
      return;
    }
    if (typeof password !== 'string' || password.length < 8) {
      res.status(400).json({ error: 'Owner password must be at least 8 characters.' });
      return;
    }

    const store = loadStore();
    if (store.ownerClaimedHash) {
      res.status(409).json({ error: 'Owner access has already been claimed. Please sign in.' });
      return;
    }

    store.ownerClaimedHash = hashPassword(password);
    saveStore(store);

    const user: AuthUser = {
      email: AUTHORIZED_OWNER_EMAIL,
      name: 'G-Creative',
      role: 'owner',
      provider: 'local',
    };
    const token = signLocalToken(user);
    res.status(201).json({ user, token });
  });

  // Listener registration (explicitly blocks owner email)
  app.post('/api/auth/register', (req, res) => {
    const { email, name, password } = req.body ?? {};
    if (!validateEmail(email)) {
      res.status(400).json({ error: 'Please enter a valid email address.' });
      return;
    }
    const normalizedEmail = email.trim().toLowerCase();
    if (isAuthorizedOwnerEmail(normalizedEmail)) {
      res.status(403).json({
        error: 'The authorized owner account cannot be created via public registration.',
      });
      return;
    }
    if (typeof password !== 'string' || password.length < 6) {
      res.status(400).json({ error: 'Password must be at least 6 characters.' });
      return;
    }

    const store = loadStore();
    if (store.users.some((u) => u.email === normalizedEmail)) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const cleanName = typeof name === 'string' && name.trim() ? name.trim().slice(0, 60) : normalizedEmail.split('@')[0];
    store.users.push({
      email: normalizedEmail,
      name: cleanName,
      role: 'listener',
      passwordHash: hashPassword(password),
      createdAt: new Date().toISOString(),
    });
    saveStore(store);

    const user: AuthUser = {
      email: normalizedEmail,
      name: cleanName,
      role: 'listener',
      provider: 'local',
    };
    const token = signLocalToken(user);
    res.status(201).json({ user, token });
  });

  // Login (owner & listeners)
  app.post('/api/auth/login', (req, res) => {
    const { email, password } = req.body ?? {};
    if (!validateEmail(email) || typeof password !== 'string' || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }

    const normalizedEmail = email.trim().toLowerCase();
    const store = loadStore();

    if (isAuthorizedOwnerEmail(normalizedEmail)) {
      const envPassword = process.env.OWNER_ADMIN_PASSWORD?.trim();
      let valid = false;

      if (envPassword) {
        const a = Buffer.from(password, 'utf-8');
        const b = Buffer.from(envPassword, 'utf-8');
        valid = a.length === b.length && crypto.timingSafeEqual(a, b);
      } else if (store.ownerClaimedHash) {
        valid = verifyPassword(password, store.ownerClaimedHash);
      } else {
        res.status(403).json({
          error: 'Owner account not claimed yet. Complete Owner First-Run Setup for geecreative246@gmail.com.',
          code: 'OWNER_NOT_CLAIMED',
        });
        return;
      }

      if (!valid) {
        res.status(401).json({ error: 'Invalid owner credentials.' });
        return;
      }

      const isAdminListed = store.adminUsers.some(
        (au) => au.email.toLowerCase() === AUTHORIZED_OWNER_EMAIL && au.role === 'owner' && au.isActive
      );
      if (!isAdminListed) {
        res.status(403).json({ error: 'Owner account is not active in admin_users.' });
        return;
      }

      const user: AuthUser = {
        email: AUTHORIZED_OWNER_EMAIL,
        name: 'G-Creative',
        role: 'owner',
        provider: 'local',
      };
      res.json({ user, token: signLocalToken(user) });
      return;
    }

    const found = store.users.find((u) => u.email === normalizedEmail);
    if (!found || !verifyPassword(password, found.passwordHash)) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }

    const user: AuthUser = {
      email: found.email,
      name: found.name,
      role: 'listener',
      provider: 'local',
    };
    res.json({ user, token: signLocalToken(user) });
  });

  // --- SONGS CATALOG ROUTES ---
  app.get('/api/songs', attachOptionalAuth, async (req: AuthenticatedRequest, res) => {
    const isOwner = req.authUser?.role === 'owner' && isAuthorizedOwnerEmail(req.authUser.email);
    const includeUnpublished = req.query.all === 'true' && isOwner;
    const songs = await getCatalogSongs(includeUnpublished);
    res.json({ songs });
  });

  app.get('/api/songs/:id', attachOptionalAuth, async (req: AuthenticatedRequest, res) => {
    const song = await getSongById(req.params.id);
    const isOwner = req.authUser?.role === 'owner' && isAuthorizedOwnerEmail(req.authUser.email);

    if (!song || (!song.published && !isOwner)) {
      res.status(404).json({ error: 'Song not found.' });
      return;
    }
    res.json({ song });
  });

  // Stream song audio with HTTP Range support (206 Partial Content for smooth scrubbing)
  app.get('/api/songs/:id/stream', attachOptionalAuth, async (req: AuthenticatedRequest, res) => {
    const song = await getSongById(req.params.id);
    const isOwner = req.authUser?.role === 'owner' && isAuthorizedOwnerEmail(req.authUser.email);

    if (!song || (!song.published && !isOwner)) {
      res.status(404).json({ error: 'Track not found.' });
      return;
    }

    const mimeType = song.audioFormat === 'mp3' ? 'audio/mpeg' : 'audio/wav';

    if (song.audioUrl.startsWith('local-audio:')) {
      const fileName = song.audioUrl.replace('local-audio:', '');
      const target = safeResolveWithin(AUDIO_UPLOADS_DIR, fileName);
      if (!target || !fs.existsSync(target)) {
        res.status(404).json({ error: 'Audio file not found on server.' });
        return;
      }

      const stat = fs.statSync(target);
      const range = req.headers.range;
      if (range) {
        const parts = range.replace(/bytes=/, '').split('-');
        const start = parseInt(parts[0], 10);
        const end = parts[1] ? parseInt(parts[1], 10) : stat.size - 1;
        if (Number.isNaN(start) || start >= stat.size || end >= stat.size) {
          res.status(416).set('Content-Range', `bytes */${stat.size}`).end();
          return;
        }
        const chunkSize = end - start + 1;
        res.writeHead(206, {
          'Content-Range': `bytes ${start}-${end}/${stat.size}`,
          'Accept-Ranges': 'bytes',
          'Content-Length': chunkSize,
          'Content-Type': mimeType,
        });
        fs.createReadStream(target, { start, end }).pipe(res);
        return;
      }

      res.writeHead(200, {
        'Content-Length': stat.size,
        'Content-Type': mimeType,
        'Accept-Ranges': 'bytes',
      });
      fs.createReadStream(target).pipe(res);
      return;
    }

    if (song.audioUrl.startsWith('storage://')) {
      const storageTarget = /^storage:\/\/([^/]+)\/(.+)$/.exec(song.audioUrl);
      const supabase = getSupabaseAdmin();
      if (!storageTarget || !supabase) {
        res.status(502).json({ error: 'Supabase audio storage is unavailable.' });
        return;
      }
      const { data, error } = await supabase.storage.from(storageTarget[1]).createSignedUrl(storageTarget[2], 60 * 60);
      if (error || !data?.signedUrl) {
        res.status(502).json({ error: error?.message || 'Unable to create an audio link.' });
        return;
      }
      res.redirect(data.signedUrl);
      return;
    }

    if (song.audioUrl.startsWith('https://')) {
      res.redirect(song.audioUrl);
      return;
    }

    const presetKey = DEMO_PRESET_MAP[song.id] ?? 'lagos-gold';
    const wavBuffer = getDemoWavBuffer(presetKey);
    const total = wavBuffer.length;
    const range = req.headers.range;

    if (range) {
      const parts = range.replace(/bytes=/, '').split('-');
      const start = parseInt(parts[0], 10);
      const end = parts[1] ? parseInt(parts[1], 10) : total - 1;
      if (Number.isNaN(start) || start >= total || end >= total) {
        res.status(416).set('Content-Range', `bytes */${total}`).end();
        return;
      }
      const chunk = wavBuffer.subarray(start, end + 1);
      res.writeHead(206, {
        'Content-Range': `bytes ${start}-${end}/${total}`,
        'Accept-Ranges': 'bytes',
        'Content-Length': chunk.length,
        'Content-Type': 'audio/wav',
      });
      res.end(chunk);
      return;
    }

    res.writeHead(200, {
      'Content-Length': total,
      'Content-Type': 'audio/wav',
      'Accept-Ranges': 'bytes',
    });
    res.end(wavBuffer);
  });

  // Record a verified stream play count
  app.post('/api/songs/:id/play', async (req, res) => {
    const song = await getSongById(req.params.id);
    if (!song || !song.published) {
      res.status(404).json({ error: 'Song not found.' });
      return;
    }

    const nextPlays = song.playCount + 1;
    if (isSupabaseServerConfigured()) {
      try {
        await updateSongInSupabase(song.id, { playCount: nextPlays });
        res.json({ playCount: nextPlays });
        return;
      } catch {
        // fallback below
      }
    }

    const store = loadStore();
    const localSong = store.songs.find((s) => s.id === req.params.id && s.published);
    if (localSong) {
      localSong.playCount += 1;
      saveStore(store);
      res.json({ playCount: localSong.playCount });
      return;
    }
    res.json({ playCount: nextPlays });
  });

  // Download route (enforces published status + free vs verified Paystack purchase)
  app.get('/api/songs/:id/download', attachOptionalAuth, async (req: AuthenticatedRequest, res) => {
    const song = await getSongById(req.params.id);
    const isOwner = req.authUser?.role === 'owner' && isAuthorizedOwnerEmail(req.authUser.email);

    if (!song || (!song.published && !isOwner)) {
      res.status(404).json({ error: 'Song not found.' });
      return;
    }

    const store = loadStore();
    if (!song.isFree && !isOwner) {
      const ref = typeof req.query.reference === 'string' ? req.query.reference.trim() : '';
      const userEmail = req.authUser?.email?.toLowerCase();
      let verifiedPurchase = false;
      try {
        if (isSupabaseServerConfigured()) {
          verifiedPurchase = await hasVerifiedPurchaseInSupabase(song.id, userEmail, ref || undefined);
        } else {
          verifiedPurchase = store.purchases.some((p) =>
            p.songId === song.id && p.status === 'verified' &&
            ((ref && p.reference === ref) || (userEmail && p.buyerEmail.toLowerCase() === userEmail))
          );
        }
      } catch (err) {
        res.status(502).json({ error: err instanceof Error ? err.message : 'Unable to check purchase.' });
        return;
      }
      if (!verifiedPurchase) {
        res.status(402).json({ error: 'This is a paid G-Creative release. Complete and verify Paystack checkout to unlock download.' });
        return;
      }
    }

    if (isSupabaseServerConfigured()) {
      try {
        await updateSongInSupabase(song.id, { downloadCount: song.downloadCount + 1 });
      } catch {
        // continue download even if counter update is transient
      }
    } else {
      const localSong = store.songs.find((s) => s.id === song.id);
      if (localSong) {
        localSong.downloadCount += 1;
        saveStore(store);
      }
    }

    const fileName = sanitizeDownloadFilename(song.title, song.audioFormat);
    const mimeType = song.audioFormat === 'mp3' ? 'audio/mpeg' : 'audio/wav';

    if (song.audioUrl.startsWith('local-audio:')) {
      const storedName = song.audioUrl.replace('local-audio:', '');
      const target = safeResolveWithin(AUDIO_UPLOADS_DIR, storedName);
      if (!target || !fs.existsSync(target)) {
        res.status(404).json({ error: 'Audio file missing.' });
        return;
      }
      res.download(target, fileName);
      return;
    }

    if (song.audioUrl.startsWith('storage://')) {
      const storageTarget = /^storage:\/\/([^/]+)\/(.+)$/.exec(song.audioUrl);
      const supabase = getSupabaseAdmin();
      if (!storageTarget || !supabase) {
        res.status(502).json({ error: 'Supabase audio storage is unavailable.' });
        return;
      }
      const { data, error } = await supabase.storage.from(storageTarget[1]).createSignedUrl(storageTarget[2], 60 * 60);
      if (error || !data?.signedUrl) {
        res.status(502).json({ error: error?.message || 'Unable to create an audio link.' });
        return;
      }
      res.redirect(data.signedUrl);
      return;
    }

    if (song.audioUrl.startsWith('https://')) {
      res.redirect(song.audioUrl);
      return;
    }

    const presetKey = DEMO_PRESET_MAP[song.id] ?? 'lagos-gold';
    const wavBuffer = getDemoWavBuffer(presetKey);
    res.setHeader('Content-Type', mimeType);
    res.setHeader('Content-Disposition', `attachment; filename="${fileName}"`);
    res.setHeader('Content-Length', wavBuffer.length);
    res.end(wavBuffer);
  });

  // --- OWNER-ONLY ADMIN ROUTES (STRICTLY geecreative246@gmail.com + public.admin_users) ---
  app.get('/api/admin/analytics', requireAuthorizedOwner, async (_req, res) => {
    const store = loadStore();
    const allSongs = await getCatalogSongs(true);
    const purchases = isSupabaseServerConfigured() ? await fetchPurchasesFromSupabase(1000) : store.purchases;
    const verifiedPurchases = purchases.filter((p) => p.status === 'verified');
    const totalRevenueNgn = verifiedPurchases.reduce((sum, p) => sum + p.amountNgn, 0);
    res.json({
      totalSongs: allSongs.length,
      publishedSongs: allSongs.filter((s) => s.published).length,
      draftSongs: allSongs.filter((s) => !s.published).length,
      totalStreams: allSongs.reduce((sum, s) => sum + s.playCount, 0),
      totalDownloads: allSongs.reduce((sum, s) => sum + s.downloadCount, 0),
      verifiedPurchasesCount: verifiedPurchases.length,
      totalRevenueNgn,
      recentPurchases: purchases.slice(-20).reverse(),
    });
  });

  app.post(
    '/api/songs',
    requireAuthorizedOwner,
    upload.fields([
      { name: 'audioFile', maxCount: 1 },
      { name: 'artworkFile', maxCount: 1 },
    ]),
    async (req: AuthenticatedRequest, res) => {
      const files = req.files as Record<string, Express.Multer.File[]> | undefined;
      const audioFile = files?.audioFile?.[0];
      const artworkFile = files?.artworkFile?.[0];

      const {
        title,
        artist,
        genre,
        description,
        releaseDate,
        isFree,
        priceNgn,
        published,
        durationSeconds,
        bpm,
        musicalKey,
      } = req.body ?? {};

      if (typeof title !== 'string' || !title.trim()) {
        res.status(400).json({ error: 'Song title is required.' });
        return;
      }
      if (typeof genre !== 'string' || !isValidGenre(genre)) {
        res.status(400).json({ error: 'Please select a valid African music genre.' });
        return;
      }
      if (!audioFile) {
        res.status(400).json({ error: 'An MP3 or WAV audio file is required.' });
        return;
      }

      const audioExt = path.extname(audioFile.originalname).toLowerCase();
      const allowedAudioMimes = ['audio/mpeg', 'audio/mp3', 'audio/wav', 'audio/x-wav', 'audio/wave'];
      let audioFormat: AudioFormat | null = null;
      if (audioExt === '.mp3' && allowedAudioMimes.includes(audioFile.mimetype)) {
        audioFormat = 'mp3';
      } else if (audioExt === '.wav' && allowedAudioMimes.includes(audioFile.mimetype)) {
        audioFormat = 'wav';
      } else if (audioExt === '.mp3' || audioExt === '.wav') {
        audioFormat = audioExt === '.mp3' ? 'mp3' : 'wav';
      }

      if (!audioFormat) {
        res.status(400).json({ error: 'Only MP3 and WAV audio files are accepted.' });
        return;
      }

      const freeFlag = isFree === true || isFree === 'true';
      const parsedPrice = freeFlag ? 0 : Math.max(0, Math.round(Number(priceNgn) || 0));
      if (!freeFlag && parsedPrice < 100) {
        res.status(400).json({ error: 'Paid tracks must be priced at least ₦100.' });
        return;
      }

      const songId = `gbest-${crypto.randomUUID().slice(0, 8)}`;
      const audioStoredName = `${songId}.${audioFormat}`;
      let audioUrl = `local-audio:${audioStoredName}`;
      let artworkUrl = '/src/assets/images/art_lagos_gold_1796739899272.jpg';

      let artworkStoredName = '';
      if (artworkFile) {
        const ext = path.extname(artworkFile.originalname).toLowerCase();
        if (!['.jpg', '.jpeg', '.png', '.webp'].includes(ext)) {
          res.status(400).json({ error: 'Album artwork must be JPG, PNG, or WEBP.' });
          return;
        }
        artworkStoredName = `${songId}${ext}`;
      }

      const supabase = getSupabaseAdmin();
      if (supabase) {
        const { error: audioErr } = await supabase.storage
          .from('music-audio')
          .upload(audioStoredName, audioFile.buffer, {
            contentType: audioFormat === 'mp3' ? 'audio/mpeg' : 'audio/wav',
            upsert: true,
          });
        if (audioErr) {
          res.status(502).json({ error: `Supabase audio upload failed: ${audioErr.message}` });
          return;
        }
        // Store a stable object reference; the stream/download routes mint short-lived signed URLs.
        audioUrl = `storage://music-audio/${audioStoredName}`;

        if (artworkFile && artworkStoredName) {
          const { error: artErr } = await supabase.storage
            .from('album-art')
            .upload(artworkStoredName, artworkFile.buffer, {
              contentType: artworkFile.mimetype,
              upsert: true,
            });
          if (artErr) {
            await supabase.storage.from('music-audio').remove([audioStoredName]);
            res.status(502).json({ error: `Supabase artwork upload failed: ${artErr.message}` });
            return;
          }
          const { data: pub } = supabase.storage.from('album-art').getPublicUrl(artworkStoredName);
          if (pub?.publicUrl) {
            artworkUrl = pub.publicUrl;
          }
        }
      } else {
        const safeAudioPath = safeResolveWithin(AUDIO_UPLOADS_DIR, audioStoredName);
        if (!safeAudioPath) {
          res.status(400).json({ error: 'Invalid audio path.' });
          return;
        }
        fs.writeFileSync(safeAudioPath, audioFile.buffer);

        if (artworkFile && artworkStoredName) {
          const safeArtPath = safeResolveWithin(ARTWORK_UPLOADS_DIR, artworkStoredName);
          if (!safeArtPath) {
            res.status(400).json({ error: 'Invalid artwork path.' });
            return;
          }
          fs.writeFileSync(safeArtPath, artworkFile.buffer);
          artworkUrl = `/api/media/artwork/${artworkStoredName}`;
        }
      }

      const baseSongFields: Omit<Song, 'id' | 'createdAt'> = {
        title: title.trim().slice(0, 120),
        artist: typeof artist === 'string' && artist.trim() ? artist.trim().slice(0, 80) : 'G-Creative',
        producer: 'G-Best Sound',
        studio: 'G-Best Sound',
        genre,
        description: typeof description === 'string' ? description.trim().slice(0, 1000) : '',
        releaseDate:
          typeof releaseDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(releaseDate)
            ? releaseDate
            : new Date().toISOString().slice(0, 10),
        durationSeconds: Math.max(10, Math.min(3600, Math.round(Number(durationSeconds) || 180))),
        bpm: Math.max(50, Math.min(220, Math.round(Number(bpm) || 108))),
        musicalKey: typeof musicalKey === 'string' && musicalKey.trim() ? musicalKey.trim().slice(0, 24) : 'G Major',
        audioUrl,
        audioFormat,
        artworkUrl,
        isFree: freeFlag,
        priceNgn: parsedPrice,
        published: published === true || published === 'true',
        playCount: 0,
        downloadCount: 0,
        ownerEmail: AUTHORIZED_OWNER_EMAIL,
      };

      if (isSupabaseServerConfigured()) {
        try {
          const inserted = await insertSongIntoSupabase(baseSongFields);
          if (!inserted) throw new Error('Supabase did not return the saved song record.');
          res.status(201).json({ song: inserted });
          return;
        } catch (err) {
          await supabase.storage.from('music-audio').remove([audioStoredName]).catch(() => undefined);
          if (artworkStoredName) {
            await supabase.storage.from('album-art').remove([artworkStoredName]).catch(() => undefined);
          }
          res.status(502).json({
            error: err instanceof Error ? err.message : 'Failed to save song to Supabase public.songs.',
            code: 'SUPABASE_SONG_INSERT_FAILED',
          });
          return;
        }
      }

      const newSong: Song = {
        ...baseSongFields,
        id: songId,
        createdAt: new Date().toISOString(),
      };
      const store = loadStore();
      store.songs.unshift(newSong);
      saveStore(store);

      res.status(201).json({ song: newSong });
    }
  );

  app.patch('/api/songs/:id', requireAuthorizedOwner, async (req, res) => {
    const {
      published,
      isFree,
      priceNgn,
      title,
      artist,
      description,
      genre,
      releaseDate,
      bpm,
      musicalKey,
    } = req.body ?? {};

    const existing = await getSongById(req.params.id);
    if (!existing) {
      res.status(404).json({ error: 'Song not found.' });
      return;
    }

    const nextIsFree = typeof isFree === 'boolean' ? isFree : existing.isFree;
    let nextPriceNgn = existing.priceNgn;
    if (nextIsFree) {
      nextPriceNgn = 0;
    } else if (priceNgn !== undefined) {
      const parsed = Math.round(Number(priceNgn));
      if (Number.isNaN(parsed) || parsed < 100) {
        res.status(400).json({ error: 'Paid tracks must be at least ₦100.' });
        return;
      }
      nextPriceNgn = parsed;
    } else if (nextPriceNgn < 100) {
      nextPriceNgn = 1500;
    }

    const sanitizedUpdates = {
      ...(typeof published === 'boolean' ? { published } : {}),
      ...(typeof title === 'string' && title.trim() ? { title: title.trim().slice(0, 120) } : {}),
      ...(typeof artist === 'string' && artist.trim() ? { artist: artist.trim().slice(0, 80) } : {}),
      ...(typeof description === 'string' ? { description: description.trim().slice(0, 1000) } : {}),
      ...(typeof genre === 'string' && isValidGenre(genre) ? { genre } : {}),
      ...(typeof releaseDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(releaseDate)
        ? { releaseDate }
        : {}),
      ...(bpm !== undefined && !Number.isNaN(Number(bpm))
        ? { bpm: Math.max(50, Math.min(220, Math.round(Number(bpm)))) }
        : {}),
      ...(typeof musicalKey === 'string' && musicalKey.trim()
        ? { musicalKey: musicalKey.trim().slice(0, 24) }
        : {}),
      isFree: nextIsFree,
      priceNgn: nextPriceNgn,
    };

    if (isSupabaseServerConfigured()) {
      try {
        const updated = await updateSongInSupabase(req.params.id, sanitizedUpdates);
        if (updated) {
          res.json({ song: updated });
          return;
        }
      } catch (err) {
        res.status(502).json({
          error: err instanceof Error ? err.message : 'Failed to update song in Supabase.',
        });
        return;
      }
    }

    const store = loadStore();
    const song = store.songs.find((s) => s.id === req.params.id);
    if (!song) {
      res.status(404).json({ error: 'Song not found.' });
      return;
    }
    Object.assign(song, sanitizedUpdates);
    saveStore(store);
    res.json({ song });
  });

  app.delete('/api/songs/:id', requireAuthorizedOwner, async (req, res) => {
    const existing = await getSongById(req.params.id);
    if (!existing) {
      res.status(404).json({ error: 'Song not found.' });
      return;
    }

    if (isSupabaseServerConfigured()) {
      try {
        await deleteSongFromSupabase(req.params.id);
        const store = loadStore();
        store.playlists = store.playlists.map((pl) => ({
          ...pl,
          songIds: pl.songIds.filter((id) => id !== req.params.id),
        }));
        saveStore(store);
        res.json({ deletedId: req.params.id });
        return;
      } catch (err) {
        res.status(502).json({
          error: err instanceof Error ? err.message : 'Failed to delete song from Supabase.',
        });
        return;
      }
    }

    const store = loadStore();
    const idx = store.songs.findIndex((s) => s.id === req.params.id);
    if (idx === -1) {
      res.status(404).json({ error: 'Song not found.' });
      return;
    }

    const [removed] = store.songs.splice(idx, 1);
    if (removed.audioUrl.startsWith('local-audio:')) {
      const safePath = safeResolveWithin(AUDIO_UPLOADS_DIR, removed.audioUrl.replace('local-audio:', ''));
      if (safePath && fs.existsSync(safePath)) fs.unlinkSync(safePath);
    }
    if (removed.artworkUrl.startsWith('/api/media/artwork/')) {
      const safeArt = safeResolveWithin(ARTWORK_UPLOADS_DIR, path.basename(removed.artworkUrl));
      if (safeArt && fs.existsSync(safeArt)) fs.unlinkSync(safeArt);
    }

    store.playlists = store.playlists.map((pl) => ({
      ...pl,
      songIds: pl.songIds.filter((id) => id !== removed.id),
    }));

    saveStore(store);
    res.json({ deletedId: removed.id });
  });

  // --- PLAYLIST ROUTES ---
  app.get('/api/playlists', attachOptionalAuth, async (req: AuthenticatedRequest, res) => {
    try {
      const email = req.authUser?.email?.toLowerCase();
      if (isSupabaseServerConfigured()) {
        const remote = await fetchPlaylistsFromSupabase(email);
        const legacy = loadStore().playlists.filter((pl) =>
          pl.ownerEmail === 'public@gcreativemusic.com' || (email && pl.ownerEmail.toLowerCase() === email)
        );
        const remoteIds = new Set(remote?.map((pl) => pl.id) || []);
        res.json({ playlists: [...(remote || []), ...legacy.filter((pl) => !remoteIds.has(pl.id))] });
        return;
      }
      const store = loadStore();
      const playlists = store.playlists.filter(
        (pl) => pl.ownerEmail === 'public@gcreativemusic.com' || (email && pl.ownerEmail.toLowerCase() === email)
      );
      res.json({ playlists });
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Unable to load playlists.' });
    }
  });

  app.post('/api/playlists', attachOptionalAuth, async (req: AuthenticatedRequest, res) => {
    const { name, description, songIds } = req.body ?? {};
    if (typeof name !== 'string' || !name.trim()) {
      res.status(400).json({ error: 'Playlist name is required.' });
      return;
    }
    const publishedSongs = await getCatalogSongs(false);
    const validSongIds = Array.isArray(songIds)
      ? [...new Set(songIds.filter((id): id is string => typeof id === 'string' && publishedSongs.some((s) => s.id === id)))]
      : [];
    const ownerEmail = req.authUser?.email?.toLowerCase() || 'public@gcreativemusic.com';
    const cleanName = name.trim().slice(0, 80);
    const cleanDescription = typeof description === 'string' ? description.trim().slice(0, 240) : '';
    try {
      if (isSupabaseServerConfigured()) {
        const playlist = await createPlaylistInSupabase({
          name: cleanName,
          description: cleanDescription,
          songIds: validSongIds,
          ownerEmail,
          isPublic: !req.authUser,
        });
        res.status(201).json({ playlist });
        return;
      }
      const store = loadStore();
      const playlist = {
        id: `pl-${crypto.randomUUID().slice(0, 8)}`,
        name: cleanName,
        description: cleanDescription,
        songIds: validSongIds,
        createdAt: new Date().toISOString(),
        ownerEmail,
      };
      store.playlists.unshift(playlist);
      saveStore(store);
      res.status(201).json({ playlist });
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Unable to save playlist.' });
    }
  });

  app.patch('/api/playlists/:id', attachOptionalAuth, async (req: AuthenticatedRequest, res) => {
    const { addSongId, removeSongId, name } = req.body ?? {};
    const callerEmail = req.authUser?.email?.toLowerCase();
    if (!callerEmail) {
      res.status(401).json({ error: 'Sign in before modifying a playlist.' });
      return;
    }
    const cleanName = typeof name === 'string' && name.trim() ? name.trim().slice(0, 80) : undefined;
    try {
      if (isSupabaseServerConfigured()) {
        if (typeof addSongId === 'string') {
          const targetSong = await getSongById(addSongId);
          if (!targetSong?.published) {
            res.status(400).json({ error: 'Only published songs can be added.' });
            return;
          }
        }
        const playlist = await updatePlaylistInSupabase(req.params.id, callerEmail, {
          ...(cleanName ? { name: cleanName } : {}),
          ...(typeof addSongId === 'string' ? { addSongId } : {}),
          ...(typeof removeSongId === 'string' ? { removeSongId } : {}),
        });
        if (!playlist) {
          res.status(404).json({ error: 'Playlist not found or you do not own it.' });
          return;
        }
        res.json({ playlist });
        return;
      }
      const store = loadStore();
      const playlist = store.playlists.find((p) => p.id === req.params.id);
      if (!playlist) {
        res.status(404).json({ error: 'Playlist not found.' });
        return;
      }
      const isOwner = req.authUser?.role === 'owner';
      if (playlist.ownerEmail !== 'public@gcreativemusic.com' && playlist.ownerEmail.toLowerCase() !== callerEmail && !isOwner) {
        res.status(403).json({ error: 'You cannot modify this playlist.' });
        return;
      }
      if (playlist.ownerEmail === 'public@gcreativemusic.com') {
        res.status(403).json({ error: 'Public curated playlists are read-only.' });
        return;
      }
      if (cleanName) playlist.name = cleanName;
      if (typeof addSongId === 'string') {
        const targetSong = await getSongById(addSongId);
        if (targetSong?.published && !playlist.songIds.includes(addSongId)) playlist.songIds.push(addSongId);
      }
      if (typeof removeSongId === 'string') playlist.songIds = playlist.songIds.filter((id) => id !== removeSongId);
      saveStore(store);
      res.json({ playlist });
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Unable to update playlist.' });
    }
  });

  // --- PAYSTACK NGN PAYMENTS: persist pending and verified records in Supabase ---
  app.post('/api/payments/initialize', attachOptionalAuth, async (req: AuthenticatedRequest, res) => {
    const secretKey = process.env.PAYSTACK_SECRET_KEY?.trim();
    if (!secretKey) {
      res.status(503).json({
        error: 'Paystack is not configured. Add PAYSTACK_SECRET_KEY and VITE_PAYSTACK_PUBLIC_KEY.',
        code: 'PAYSTACK_NOT_CONFIGURED',
      });
      return;
    }
    const { songId, email } = req.body ?? {};
    const buyerEmail = validateEmail(email) ? email.trim().toLowerCase() : req.authUser?.email?.toLowerCase();
    if (!buyerEmail) {
      res.status(400).json({ error: 'A valid buyer email address is required.' });
      return;
    }
    const song = await getSongById(songId);
    if (!song || !song.published) {
      res.status(404).json({ error: 'Track not found.' });
      return;
    }
    if (song.isFree || song.priceNgn <= 0) {
      res.status(400).json({ error: 'This track is free to download.' });
      return;
    }
    const reference = `GCREATIVE_${Date.now()}_${crypto.randomBytes(4).toString('hex')}`;
    const baseUrl = process.env.APP_URL?.trim() || `${req.protocol}://${req.get('host')}`;
    try {
      const response = await fetch('https://api.paystack.co/transaction/initialize', {
        method: 'POST',
        headers: { Authorization: `Bearer ${secretKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          email: buyerEmail,
          amount: Math.round(song.priceNgn * 100),
          currency: 'NGN',
          reference,
          callback_url: `${baseUrl}/?paystack_ref=${encodeURIComponent(reference)}&song_id=${encodeURIComponent(song.id)}`,
          metadata: { song_id: song.id, song_title: song.title, studio: 'G-Best Sound' },
        }),
      });
      const data = (await response.json()) as {
        status: boolean;
        message: string;
        data?: { authorization_url: string; access_code: string; reference: string };
      };
      if (!response.ok || !data.status || !data.data) {
        res.status(502).json({ error: data.message || 'Failed to initialize Paystack transaction.' });
        return;
      }
      const pendingRecord: PurchaseRecord = {
        id: `pur-${crypto.randomUUID().slice(0, 8)}`,
        songId: song.id,
        songTitle: song.title,
        buyerEmail,
        reference: data.data.reference,
        amountNgn: song.priceNgn,
        currency: 'NGN',
        status: 'pending',
        createdAt: new Date().toISOString(),
      };
      if (isSupabaseServerConfigured()) {
        await upsertPurchaseInSupabase(pendingRecord);
      } else {
        const store = loadStore();
        store.purchases.push(pendingRecord);
        saveStore(store);
      }
      res.json({
        authorizationUrl: data.data.authorization_url,
        accessCode: data.data.access_code,
        reference: data.data.reference,
        amountNgn: song.priceNgn,
      });
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Unable to initialize or save Paystack transaction.' });
    }
  });

  app.post('/api/payments/verify', async (req, res) => {
    const secretKey = process.env.PAYSTACK_SECRET_KEY?.trim();
    if (!secretKey) {
      res.status(503).json({ error: 'Paystack verification unavailable until PAYSTACK_SECRET_KEY is configured.', code: 'PAYSTACK_NOT_CONFIGURED' });
      return;
    }
    const { reference, songId } = req.body ?? {};
    if (typeof reference !== 'string' || !/^[a-zA-Z0-9_-]{6,100}$/.test(reference)) {
      res.status(400).json({ error: 'Invalid Paystack transaction reference.' });
      return;
    }
    const song = await getSongById(songId);
    if (!song) {
      res.status(404).json({ error: 'Song not found.' });
      return;
    }
    try {
      const existing = isSupabaseServerConfigured()
        ? await fetchPurchaseByReferenceFromSupabase(reference)
        : loadStore().purchases.find((p) => p.reference === reference) || null;
      if (existing && existing.songId !== song.id) {
        res.status(409).json({ error: 'This payment reference belongs to a different song.' });
        return;
      }
      const response = await fetch(`https://api.paystack.co/transaction/verify/${encodeURIComponent(reference)}`, {
        headers: { Authorization: `Bearer ${secretKey}` },
      });
      const payload = (await response.json()) as {
        status: boolean;
        message: string;
        data?: {
          status: string;
          amount: number;
          currency: string;
          reference: string;
          customer?: { email?: string };
          metadata?: { song_id?: string };
        };
      };
      if (!response.ok || !payload.status || !payload.data) {
        res.status(400).json({ error: payload.message || 'Paystack verification failed.' });
        return;
      }
      const tx = payload.data;
      const expectedKobo = Math.round(song.priceNgn * 100);
      if (
        tx.status !== 'success' ||
        tx.currency !== 'NGN' ||
        tx.amount !== expectedKobo ||
        tx.reference !== reference ||
        tx.metadata?.song_id !== song.id ||
        (existing && tx.customer?.email && tx.customer.email.toLowerCase() !== existing.buyerEmail.toLowerCase())
      ) {
        if (existing) {
          const failed = { ...existing, status: 'failed' as const };
          if (isSupabaseServerConfigured()) await upsertPurchaseInSupabase(failed);
          else {
            const store = loadStore();
            const index = store.purchases.findIndex((p) => p.reference === reference);
            if (index >= 0) store.purchases[index] = failed;
            saveStore(store);
          }
        }
        res.status(402).json({ error: `Payment could not be verified for the required ₦${song.priceNgn.toLocaleString()} NGN.` });
        return;
      }
      const verifiedAt = new Date().toISOString();
      const purchase: PurchaseRecord = {
        id: existing?.id || `pur-${crypto.randomUUID().slice(0, 8)}`,
        songId: song.id,
        songTitle: song.title,
        buyerEmail: existing?.buyerEmail || tx.customer?.email?.toLowerCase() || 'verified-buyer@paystack',
        reference,
        amountNgn: Math.round(tx.amount / 100),
        currency: 'NGN',
        status: 'verified',
        createdAt: existing?.createdAt || verifiedAt,
        verifiedAt,
      };
      if (isSupabaseServerConfigured()) await upsertPurchaseInSupabase(purchase);
      else {
        const store = loadStore();
        const index = store.purchases.findIndex((p) => p.reference === reference);
        if (index >= 0) store.purchases[index] = purchase;
        else store.purchases.push(purchase);
        saveStore(store);
      }
      res.json({ verified: true, purchase });
    } catch (err) {
      res.status(502).json({ error: err instanceof Error ? err.message : 'Unable to verify transaction with Paystack.' });
    }
  });

  // Vite dev middleware or static production build
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`G-Creative Official Music running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
