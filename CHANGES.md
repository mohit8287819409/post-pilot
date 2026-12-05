# Changes (this session)

## Safety / secrets
- Removed hardcoded PocketBase admin password/email from `README.md` and replaced with env/setup placeholders.
- Sanitized `.billing-trace.log` (cleared) and made billing trace scrubbing redact any `*email*` fields (`server/plans.js`).
- Hardened `.gitignore` to ignore `.env*` (except `.env.example`), `pb/`, logs, dist, node_modules, billing trace.

## Per-user platform credentials (public multi-user)
- Added `server/platformCreds.js` to store/read per-user platform app credentials (YouTube/Meta/X) with env fallback for legacy single-owner setups.
- Added PocketBase collection `platform_credentials` in `server/bootstrap.js` (server-only rules).
- Updated OAuth flow to use the logged-in user's saved credentials (`server/routes/oauth.js`).
- Updated YouTube/X adapters to refresh tokens using per-user credentials (`server/adapters/youtube.js`, `server/adapters/x.js`).
- Updated publish/config logic to consider per-user credentials (`server/publish.js`, `server/routes/api.js`).
- Added API endpoints: `GET/PUT/DELETE /api/platform-credentials/:platform`.
- Updated Accounts UI to let each user save their own App ID/Client ID/Secret and see redirect URI (`client/src/pages/Accounts.jsx`). Telegram remains bot-token-per-connection.

## Agent / video pipeline (partial, safety-focused)
- Removed thumbnail-slideshow dependency from pilot path: deleted `server/agent/visuals.js` and removed `collectSceneMedia` usage from `server/agent/pilot.js`.
- Non-cartoon runs now generate original AI scene images (no third-party thumbnails/frames) and fail if any scene visual is missing (no gradient/placeholder fallback).
- Manual agent runs default to preview-only (`publish=false`) in `server/routes/agent.js`.
- Added Veo (Gemini API) image-to-video adapter skeleton in `server/agent/videoGenAdapter.js` with `VIDEO_PROVIDER`/`VEO_MODEL` selection and provider fallback order.
- Fixed production pipeline QC to probe real MP4 duration via ffprobe (not WAV header) and fail on bad duration (`server/agent/productionPipeline.js`).
- Removed "accept anyway on last QC attempt" for image QC in production pipeline; now fails with a clear error.

## Admin / UI
- Added basic admin overview API: `GET /api/admin/overview` (admin-only) (`server/routes/api.js`).
- Added Admin page (`client/src/pages/Admin.jsx`) and route/nav entry (visible to admins).

## Docs / config
- Rewrote Auto Pilot README section to remove thumbnail-based description and document the intended original-AI pipeline.
- Updated `.env.example` with `VIDEO_PROVIDER`, `VEO_MODEL`, `VEO_RESOLUTION` (commented), `MAX_ANIMATED_SCENES`, `DAILY_VIDEO_GEN_SECONDS_CAP`, `TTS_PROVIDER` and safer admin password placeholder.

## New env vars
- `VIDEO_PROVIDER` (veo|runway|luma|kling)
- `VEO_MODEL` (default `veo-3.1-generate-preview`)
- `VEO_RESOLUTION` (optional, e.g. 720p/1080p)
- `MAX_ANIMATED_SCENES` (default 4)
- `DAILY_VIDEO_GEN_SECONDS_CAP` (default 120)
- `TTS_PROVIDER` (default gemini)

## What still needs manual work (important)
- **Cloudflare Pages hosting mismatch:** this app is not a static-only site. It needs a Node/Express server, PocketBase, ffmpeg, background scheduler, and local/temp files. Cloudflare Pages can host only the frontend build; the API/PocketBase/ffmpeg must run on a server (VPS/Railway/Fly.io/Render/etc.). For a real public deploy, point frontend API calls to that server and set HTTPS `PUBLIC_URL`/`APP_URL`.
- **GitHub push:** repo is committed locally, but no Git remote is configured in this environment. Add your remote and push:
  - `git remote add origin <YOUR_GITHUB_REPO_URL>`
  - `git branch -M main`
  - `git push -u origin main`
- **Full pipeline spec not fully completed:** Veo adapter is wired (REST predictLongRunning) but not end-to-end verified with real Veo quota; TTS is not yet consolidated into a single-request-per-run split-by-timing flow; productionPipeline is not fully generalized for every non-cartoon mode; contact-sheet extraction/UI stage-per-scene provider details and daily video-gen seconds cap enforcement need finishing; renderer caption word-chunk timing and QC ffprobe stream checks can be expanded.
- **Real keys needed for real AI video motion:** `GEMINI_API_KEY` (and Veo access/billing/quota) or Runway/Luma/Kling keys. Without them, system uses original AI images + ffmpeg motion/fallback where configured.
- **.env was not read/modified.** Keep secrets out of git.

## Verification
- `npm run build` passed.