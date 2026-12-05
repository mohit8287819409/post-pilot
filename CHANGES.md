# Changes

## Safety / secrets
- Removed hardcoded PocketBase admin password/email from `README.md`; replaced with env/setup placeholders.
- Sanitized `.billing-trace.log` (cleared) and made billing trace redact any `*email*` fields (`server/plans.js`).
- Hardened `.gitignore` to ignore `.env*` (except `.env.example`), `pb/`, logs, dist, node_modules, billing trace.

## Thumbnail-slideshow removal (copyright/reused-content safety)
- Deleted `server/agent/visuals.js` and removed all `collectSceneMedia`/thumbnail usage from `server/agent/pilot.js`.
- Removed third-party thumbnail/"Visual: <channel>" credit path from the agent flow.
- Runs now fail with a clear error if scene visuals cannot be generated (no gradient/placeholder fallback).

## Production pipeline (default for Auto Pilot/manual runs)
- `server/agent/pilot.js` now routes Auto Pilot/manual runs through `server/agent/productionPipeline.js` (default path).
- Manual runs default to preview-only (`publish=false`) in `server/routes/agent.js`; upload happens only on approval/publish path.
- `server/agent/productionPipeline.js` updated to work across visual modes using shot-list generation, original AI image generation, optional motion generation, single-request TTS + split, ffmpeg render, QC, and preview/upload stages.

## Script / shot list
- Added `generateShotList()` in `server/agent/creator.js`: hook-first structure, per-scene narration/onScreen (<=6 words)/English visualPrompt/motionPrompt/duration (3-8s), consistent style/character descriptor, and basic copyrighted/celebrity-name sanitization to original-character concept.

## Motion / providers
- Added Veo adapter in `server/agent/videoGenAdapter.js` using Gemini API (`GEMINI_API_KEY`) long-running video generation endpoint (`predictLongRunning` + poll + download), configurable via `VEO_MODEL`.
- Kept Runway/Luma/Kling adapters and provider fallback.
- Added `VIDEO_PROVIDER` selection, `MAX_ANIMATED_SCENES` (default 4), `DAILY_VIDEO_GEN_SECONDS_CAP` (default 120), and concurrency-limited image generation (`VIDEO_GEN_CONCURRENCY`, default 2).

## Voice / render / QC
- Voice: one TTS request for full narration, then split into scene audio by timing/word-proportion (fallback to per-scene TTS only if single request fails).
- Renderer: exported `runFfmpeg` for pipeline utilities; existing ffmpeg assembly keeps captions/music/motion/1080x1920 output.
- QC: final video uses ffprobe duration (`probeDuration`) instead of WAV-duration-on-mp4; fails on small/invalid-duration output; checks stream presence; no silent accept on failed image QC.
- Contact sheet: pipeline generates a tiled contact-sheet frame image during preview render (best-effort attach).

## UI / admin / accounts
- Accounts page supports per-user platform App Keys (YouTube/Meta/X) stored server-side; redirect URI shown in UI.
- Added basic admin API (`GET /api/admin/overview`) and admin page (`/app/admin`, admin-only nav).
- Agent UI copy updated to original-AI pipeline (removed "Trending photos/real trending visuals" wording); added `video_engine` and `max_animated_scenes` settings fields.

## Docs / config / tests
- Updated `.env.example` with video/TTS/cap env vars and safer admin placeholder.
- Rewrote README Auto Pilot section.
- Extended `scripts/test-renderer.mjs` to preview-only mock pipeline smoke test; prints provider per scene, final duration, resolution, file size, contact-sheet path. Uses no external API keys.

## New env vars
- `VIDEO_PROVIDER` = veo|runway|luma|kling
- `VEO_MODEL` (default `veo-3.1-generate-preview`)
- `VEO_RESOLUTION` (optional)
- `MAX_ANIMATED_SCENES` (default 4)
- `DAILY_VIDEO_GEN_SECONDS_CAP` (default 120)
- `VIDEO_GEN_CONCURRENCY` (default 2)
- `TTS_PROVIDER` (default gemini)

## Verification
- `npm run build` passed.
- `node scripts/test-renderer.mjs` passed (mock preview-only; no API keys). Output included provider-per-scene, duration, resolution, file size, contact-sheet path.

## Manual steps required
- **Push to GitHub (no remote configured here):**
  - `git remote add origin <YOUR_GITHUB_REPO_URL>`
  - `git push -u origin master` (or rename branch to `main` then push)
- **Real AI video keys (for real generation, not mock):** set `GEMINI_API_KEY` (script/TTS; Veo needs Gemini API access/billing/quota for the configured model). Optional motion providers: `RUNWAYML_API_SECRET`, `LUMA_API_KEY`, `KLINGAI_API_KEY`.
- **Cloudflare Pages cannot host the full app** (Node/Express API + PocketBase + ffmpeg + scheduler/temp files). Deploy frontend (`dist/`) to Cloudflare Pages, but run API+PocketBase+ffmpeg on a separate HTTPS server/VPS and point `APP_URL`/`PUBLIC_URL`/frontend API base to it.
- **PocketBase schema:** if your existing PB collections are old, restart server so bootstrap runs; verify `agent_runs`/settings fields used by new UI (`video_engine`, `max_animated_scenes`, `animation_providers`, `video_duration`, `video_size`) exist or are stored as allowed JSON/text fields.
- **I did not read/modify .env and did not commit secrets.**
