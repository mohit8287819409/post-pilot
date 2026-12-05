# PostPilot

One post, everywhere. A self-hosted social publishing app with an AlphaPost-style
interface, PocketBase for auth + data, and real publishing adapters for YouTube,
Instagram, Facebook Pages, X and Telegram.

## What's inside

| Area | Status |
| --- | --- |
| YouTube publishing (videos, Shorts, visibility control) | Live — verified end-to-end |
| Instagram publishing (feed, carousel, reels) | Code complete, needs Meta credentials |
| Facebook Page publishing (text, photo, video) | Code complete, needs Meta credentials |
| X publishing (text + media) | Code complete, needs X credentials |
| Telegram publishing (message, photo, video) | Live — bot token entered in the UI |
| Shorts maker (ffmpeg clip cutting + burned captions) | Live |
| AI captions (Gemini / OpenAI / built-in fallback) | Live |
| Carousel maker (10 images → Instagram swipe post) | Live |
| Creator community (threads, likes, replies) | Live |
| Best-time suggestions (your history + benchmarks) | Live |
| Auto Pilot — writes, pulls trending photos, voices, renders and uploads Shorts on its own | Live — verified end-to-end |
| Scheduler, calendar, drafts, activity log | Live |

## Requirements

- Node.js 20+
- Windows / macOS / Linux
- No database server needed — PocketBase ships as a single binary

## Install

```bash
npm install
npm run setup     # downloads PocketBase, creates .env, sets up the admin account
npm run dev       # PocketBase + API + Vite dev server
```

Open **http://localhost:5174**.

PocketBase admin dashboard: `http://127.0.0.1:8090/_/` (use the admin credentials you set in `.env` / during setup).

Production:

```bash
npm run build     # bundles the client into dist/
npm start         # API serves dist/ + API on http://localhost:8787
```

## Environment

Copy `.env.example` to `.env` (or let `npm run setup` do it) and fill in what you
need. Everything is optional except the PocketBase settings.

```env
PORT=8787
APP_URL=http://localhost:5174
PUBLIC_URL=http://localhost:8787

PB_URL=http://127.0.0.1:8090
PB_ADMIN_EMAIL=
PB_ADMIN_PASSWORD=
APP_SECRET=change-me-to-a-long-random-string

# YouTube
GOOGLE_CLIENT_ID=
GOOGLE_CLIENT_SECRET=
YOUTUBE_PRIVACY=public

# Instagram + Facebook
META_APP_ID=
META_APP_SECRET=
META_GRAPH_VERSION=v21.0

# X
X_CLIENT_ID=
X_CLIENT_SECRET=

# AI captions (optional)
GEMINI_API_KEY=
OPENAI_API_KEY=

# false = missing credentials become hard errors instead of simulated posts
DEMO_MODE=false
```

`PUBLIC_URL` must be a **public HTTPS** address for Instagram, Facebook and
Telegram media — those platforms download your file from the internet before
publishing. On localhost use a tunnel (cloudflared, ngrok) and point `PUBLIC_URL`
at it.

## Auto Pilot

`/app/agent` is a hands-off video agent. Give it one line - or turn on autopilot and give it nothing - and it runs a staged production pipeline:

1. Read your channel stats and recent uploads.
2. Pull YouTube trending + rising videos for your region and niche.
3. Pick the topic with the strongest momentum (or use your instruction).
4. Write a hook-first script and shot list with Gemini (original visuals only; no third-party thumbnails/frames).
5. Generate scene visuals with the configured AI image/video provider (Veo/Runway/Luma/Kling adapters; image+motion fallback when video generation is unavailable).
6. Synthesize voiceover (Gemini TTS by default) and sync scene timing to audio.
7. Render a 1080x1920 MP4 with ffmpeg (captions, transitions, music ducking).
8. Run QC (duration/resolution/audio/placeholder checks + contact sheet) and only upload when QC passes and publish is enabled.
9. Respect daily upload/cost caps and keep a full run log in the UI.

Requirements:

- A connected YouTube channel.
- `GEMINI_API_KEY` in .env (script/analysis/TTS; also used by Veo adapter when configured).
- A video/image generation provider key for real AI motion (`VIDEO_PROVIDER` + provider key). Without it, runs fail instead of rendering placeholder/thumbnail videos.
- The bundled `ffmpeg-static` binary (installed with `npm install`).

## Connecting platforms

1. **YouTube** — Google Cloud project → enable *YouTube Data API v3* → OAuth client
   (Web application) with redirect URI `http://localhost:8787/api/oauth/youtube/callback`
   → put the keys in `.env` → Accounts → Connect.
2. **Instagram** — Meta app → Facebook Login for Business → redirect URI
   `http://localhost:8787/api/oauth/instagram/callback` → needs an Instagram
   Business/Creator account linked to a Facebook Page.
3. **Facebook** — same Meta app → redirect URI
   `http://localhost:8787/api/oauth/facebook/callback` → every Page you manage is
   imported as its own account.
4. **X** — developer.x.com app with Read+Write permissions → redirect URI
   `http://localhost:8787/api/oauth/x/callback`.
5. **Telegram** — create a bot with @BotFather, add it to your channel, then paste
   the bot token + chat id in Accounts. No `.env` keys needed.

## Tools

- **Shorts maker** (`/app/tools/shorts`) — upload a long video, split it into
  vertical clips, burn in captions, download or drop straight into a post.
  Powered by the bundled `ffmpeg-static` binary.
- **AI captions** (`/app/tools/captions`) — topic in, hooks + caption + hashtags
  out. Uses Gemini or OpenAI when a key is present, otherwise a built-in generator.
- **Carousel maker** (`/app/tools/carousel`) — arrange up to 10 images and publish
  them as an Instagram carousel.
- **Creator community** (`/app/tools/community`) — ask questions, reply, like.
- **Best time to post** (`/app/tools/best-time`) — suggested slots from your own
  publishing history, falling back to platform benchmarks.

## Project layout

```
client/           React + Vite front end
server/           Express API
  adapters/       One file per platform (youtube, instagram, facebook, x, telegram)
  agent/          Auto Pilot (analysis, script + TTS, trending visuals, ffmpeg renderer, orchestrator)
  tools/          shorts (ffmpeg), captions (AI), besttime (analytics)
  routes/         api.js, oauth.js, tools.js, agent.js
  bootstrap.js    PocketBase schema creation/migration
  publish.js      Target preparation + publish state machine
scripts/dev.mjs   Starts PocketBase, API and Vite together
pb/               PocketBase binary + data
```

## Notes

- Tokens are stored in PocketBase and never returned to the browser (the API strips
  `access_token` / `refresh_token` from account responses).
- OAuth state is signed with `APP_SECRET` and expires after 10 minutes.
- Deleting a post also deletes the published YouTube video (requires the
  `youtube.force-ssl` scope, granted on the next connect).
