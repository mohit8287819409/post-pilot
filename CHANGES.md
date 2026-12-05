# Changes — PostPilot (Google login, kids cartoon videos, reference input)

## Safety (ongoing)
- `.env`, `.env.*` (except `.env.example`), `pb/`, `pb/pb_data/`, `pb/pocketbase.exe`, `dist/`, `node_modules/`,
  `*.log`, `.billing-trace.log`, `*.mp4`, `*.db*` all in `.gitignore`. Nothing secret is committed.
- `.env.example` uses placeholders (`admin@example.com`, `change-me`, empty API keys). The real `.env` was never
  read, printed or committed.
- No real API keys/tokens/passwords found in tracked files (secret scan clean).

## FEATURE 1: "Continue with Google" (Login + Register)
**New files**
- `server/routes/googleLogin.js` — server-side Google OAuth login flow:
  - `GET /api/auth/google/start` → redirects to Google with scopes `openid email profile` only, PKCE (S256),
    signed `state` (10-min expiry via `server/state.js`).
  - `GET /api/auth/google/callback` → verifies state + PKCE, exchanges code, verifies ID token (issuer,
    audience = client id, expiry) and requires `email_verified=true`.
  - Finds/creates PocketBase `users` record by email, stores `google_id`, never lets a different google_id
    take over an existing account.
  - Mints PocketBase token via superuser impersonate endpoint (`pb.asAdmin()`).
  - Redirects to client with a one-time code (60s, single-use); `POST /api/auth/google/exchange` returns
    the PocketBase token + user record (never in URL).
- `server/routes/api.js` — mounts `/auth/google` router, adds cookie parsing middleware and
  `GET /api/auth/providers` (reports whether Google is configured so the button can be hidden).
- `server/bootstrap.js` — adds `google_id` field to PocketBase `users` collection.
- `server/index.js` — `app.set('trust proxy', true)` and CORS restricted to `APP_URL`/`PUBLIC_URL`.

**Modified**
- `client/src/context/AuthContext.jsx` — adds `loginWithGoogle()` handling the `/login?google_code=` callback
  and starting the flow.
- `client/src/pages/Login.jsx` — "Continue with Google" button (inline SVG Google "G" logo), plus `?error=` toast handling.
- `client/src/pages/Register.jsx` — same Google button.
- `.env.example` — documents `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` and redirect URI
  `{PUBLIC_URL}/api/auth/google/callback`.

**Rate limiting**: inline per-IP limiter (6 req/60s) on Google auth endpoints.

## FEATURE 2: Better kids / cartoon videos
- `server/agent/options.js` — 4-6 ORIGINAL character presets (Chotu, Babloo Bear, Mimi Mouse, Tito Robot,
  Cute baby, Funny animal, Cartoon kid, Funny mascot) — no copyrighted/channel-lookalike names. Removed
  Sheru Bhai / Billa / Sheru+Billa. Added 5 visual styles (3D Pixar-like, 2D Flat Kids, Clay/Stop-motion,
  Storybook, Neon Pop), each with a long fixed prompt reused verbatim via `characterBible.js`.
- `server/agent/creator.js` — `generateShotList()` and `generateStory()` upgraded: hook in first 2s,
  one problem, two escalating beats, punchline, loop ending. Per-scene: narration, onScreen <= 6 words,
  English visualPrompt, motionPrompt (character action + expression + camera move), duration 3-8s,
  sound-effect cue. Copyrighted/celebrity names sanitized to original look-alike concepts.
- `server/agent/qualityControl.js` — keeps `inspectImage`/`llmSanityCheck`, regenerates up to
  `MAX_REGENERATE_ATTEMPTS`, then FAILs the run. Rejects baked-in text/watermarks/extra faces. No silent accept.
- `assets/music/README.md`, `assets/sfx/README.md` — document royalty-free files to drop in; renderer mixes
  them under the voice (already wired via `makeMusicBed`).

## FEATURE 3: "Make something like this" reference input
- `server/routes/agent.js` — new `POST /agent/reference/analyze` (multipart, requireUser):
  - Accepts YouTube link (strict URL validation: only youtube.com/youtu.be/m.youtube.com 11-char IDs — SSRF safe),
    image upload (<=10 MB, png/jpg/webp) or video upload (<=200 MB, mp4/mov/webm).
  - YouTube link: fetches metadata via YouTube Data API using the user's connected account; analyzes thumbnail
    as analysis input only (never downloads/copies the video or thumbnail into output).
  - Image/video upload: Gemini vision produces a "style brief" (art style, color palette, generic character
    archetype, camera work, pacing, hook type, caption style, music mood, narration style). Named
    characters/brands are stripped from the brief.
  - Non-owned reference: style brief only, no frames copied into output. Owned reference (checkbox):
    image/key frame may be kept as Character Bible reference for consistency.
  - Saves a staging `agent_runs` record; returns style brief + concept + audit notice.
- `client/src/pages/Agent.jsx` — "Make something like this" section: YouTube link input, file upload,
  "I own this" checkbox, concept text, style-brief preview, notice that output uses an original character.
- `server/agent/productionPipeline.js` + `server/agent/creator.js` — style brief passed into story/shot-list
  generation; guard strips named characters/brands.

## Deployment readiness
- `GET /api/health` exists. All URLs built from `APP_URL`/`PUBLIC_URL` (not hard-coded localhost).
- `MAX_CONCURRENT_RENDERS=1` (env) — global concurrent render limit in `server/agent/pilot.js`.
- Multer limits: image <=10 MB, video <=200 MB; temp files cleaned up on success and failure.
- Long renders run as background jobs with progress saved to `agent_runs`.

## New env vars (in .env.example)
- `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` (Google login + YouTube)
- `VITE_PUBLIC_URL` (frontend public URL)
- `MAX_CONCURRENT_RENDERS` (default 1)
- Existing: `VIDEO_PROVIDER`, `VEO_MODEL`, `MAX_ANIMATED_SCENES`, `DAILY_VIDEO_GEN_SECONDS_CAP`,
  `VIDEO_GEN_CONCURRENCY`, `TTS_PROVIDER`

## Verification
- `npm run build` passes.
- `node scripts/test-renderer.mjs` passes (preview-only mock): provider per scene, duration 7.74s,
  resolution 1080x1920, file size 5816 KB, contact-sheet path printed. No external API keys used.
- `node scripts/test-google-flow.mjs` verifies state sign/verify, expiry, bad state, YouTube URL validation.
- Real AI video keys (for real generation, not mock): `GEMINI_API_KEY` (script/TTS; Veo needs Gemini API
  access/billing/quota). Optional motion: `RUNWAYML_API_SECRET` / `LUMA_API_KEY` / `KLINGAI_API_KEY`.
- For Google login: configure Google OAuth in PocketBase admin with redirect URI
  `{PUBLIC_URL}/api/auth/google/callback` (and `http://localhost:5174` equivalent for dev).

## Manual steps
- Push to GitHub (remote already set): `git push origin main`
- Deploy frontend (`dist/`) to Cloudflare Pages; deploy API + PocketBase + ffmpeg to a separate HTTPS server
  (Cloudflare Pages cannot host the full Node/PocketBase/ffmpeg stack).
- Set `PUBLIC_URL`/`APP_URL` to your HTTPS domain. Register Google OAuth redirect URI in Google Cloud Console.
- Restart PocketBase so the new `google_id` user field is applied.
