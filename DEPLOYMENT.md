# Google AI Studio / Cloud Run deployment configuration

The hosted production app must use Supabase for durable song metadata and media storage. It must not rely on the container's local filesystem or JSON store, because those are not durable across Cloud Run instances or restarts.

## Required secrets and environment variables

Configure these in Google AI Studio Secrets / the Cloud Run service environment, then republish:

| Variable | Purpose | Exposure |
| --- | --- | --- |
| `SUPABASE_URL` | Supabase project URL used by the server | Server only |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-side Supabase Storage and database access | **Server only; never put in frontend code** |
| `VITE_SUPABASE_URL` | Supabase URL compiled into the browser client | Public configuration |
| `VITE_SUPABASE_ANON_KEY` | Supabase publishable/anon key compiled into the browser client | Public configuration |
| `SESSION_SECRET` | Stable random secret for signed application sessions | Server only |

`VITE_*` values are read by Vite during the frontend build, so they must be present in the AI Studio build/publish environment, not merely added after the frontend bundle has already been built.

Optional payment configuration:

- `PAYSTACK_SECRET_KEY` — server-only Paystack secret.
- `VITE_PAYSTACK_PUBLIC_KEY` — public Paystack key used by the browser.

Google AI Studio normally injects `GEMINI_API_KEY` for Gemini calls.

## Supabase resources expected by the app

- `public.songs` stores track metadata.
- `music-audio` is the private bucket for MP3/WAV files.
- `album-art` is the public bucket for artwork.

The app's production owner-management routes now return a clear HTTP 503 configuration error if the server-side Supabase variables are missing. This deliberately prevents a misleading success message when a song would otherwise be written only to ephemeral local storage.

## Safe verification after republishing

1. Open `/api/integrations/status` and confirm `supabaseConfigured`, `supabaseServerConfigured`, and `supabaseClientConfigured` are all `true`, with `missingSupabaseVariables` empty.
2. Upload one small test MP3 with a cover image.
3. Confirm a row appears in `public.songs`, an object appears in `music-audio`, and artwork appears in `album-art`.
4. Test playback and download.
5. Only then publish additional tracks.

Never paste secret values into GitHub source files, screenshots, or chat messages.
