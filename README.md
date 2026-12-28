# SoundSync

Turn every phone and laptop into one synchronized speaker. SoundSync pairs a FastAPI WebSocket signaling + clock-sync backend with a React + Vite + Tailwind CSS frontend supporting multi-platform embedded media and optional WebRTC P2P desktop tab audio.

**Live App:** [https://server2.tail76d115.ts.net/](https://server2.tail76d115.ts.net/)

## Architecture

![SoundSync Architecture](docs/architecture.png)

## Features

- **Multi-Platform Synced Media:**
  - **YouTube** (built-in in-app search + 16:9 theater player)
  - **Spotify** (Spotify iFrame Embed + optional Spotify Web Playback SDK)
  - **SoundCloud** (Widget API sync)
  - **Mixcloud** (Widget API sync)
  - **Vimeo** (`@vimeo/player` SDK)
  - **Twitch VODs** (Twitch Embed SDK)
  - **Direct Audio** (`.mp3`, `.wav`, `.ogg`, `.m4a` with Web Audio `DelayNode` 0–500ms)
- **Sub-Second Clock Sync:** 6-sample NTP-style `ping_sync`/`pong_sync` offset estimation (discarding high-RTT outliers) with 15s automatic re-sync.
- **Mobile-Ready Controls:** One-tap audio unlock gate for iOS Safari / Android Chrome, Screen Wake Lock, independent device volume, and per-device `±500ms` sync nudge persisted in `localStorage`.
- **Optional Desktop Tab Audio (WebRTC P2P):** Stream live browser tab audio directly to up to `MAX_LISTENERS_PER_ROOM` (default: `6`) listeners.
- **Platform-Authentic Themes + Light/Dark Mode:** Adapts to YouTube, Spotify, SoundCloud, Mixcloud, Vimeo, and Twitch palettes with a header Light/Dark toggle.

---

## Quick Start with Docker Compose

From the repository root:

```bash
docker compose up --build -d
```

- **Frontend (Nginx + SPA + WS proxy):** `http://localhost:5173`
- **Backend (FastAPI):** `http://localhost:8000` (health check: `/health`)

To stop the stack:

```bash
docker compose down
```

### Optional Environment Variables

You can pass these when running `docker compose up --build`:

| Variable | Default | Description |
| --- | --- | --- |
| `MAX_LISTENERS_PER_ROOM` | `6` | Maximum listeners allowed per room (`4002` close code when full) |
| `VITE_PUBLIC_URL` | `https://harir.tail76d115.ts.net/` | Base URL used for the Host QR code and share link |
| `VITE_SPOTIFY_CLIENT_ID` | *(empty)* | Optional Spotify OAuth Client ID for Web Playback SDK |
| `VITE_SPOTIFY_REDIRECT_URI` | *(empty)* | Optional Spotify PKCE Redirect URI (`127.0.0.1` or `https://` required) |

---

## Local Development (Without Docker)

### 1. Start the Backend (`backend/`)

```bash
cd backend
uv sync
uv run uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

### 2. Start the Frontend (`frontend/`)

```bash
cd frontend
npm install
npm run dev -- --host
```

Vite proxies `/api`, `/health`, and `/ws` directly to `http://127.0.0.1:8000`, so phones only need access to port `5173`.

### 3. HTTPS for Mobile Devices (Tailscale Serve)

If your router isolates Wi-Fi devices or you want HTTPS on phones:

```bash
tailscale serve 5173
```

Open the resulting `https://<machine>.ts.net` URL on your laptop and scan the Room QR code from your phone.

---

## CI/CD (GitHub Actions Self-Hosted Runner)

The workflow in `.github/workflows/ci-cd.yml` runs on every push to `main`:
1. **`test` job:** Runs `uv run pytest -v` in `backend/` and `npm test && npm run build` in `frontend/`.
2. **`deploy` job:** Stops the old containers (`docker compose down --remove-orphans`), builds and starts the new containers (`docker compose up -d --build`), prunes dangling images, and checks `http://127.0.0.1:8000/health`.

### One-Time Local Server Setup
1. Ensure `uv`, `node`/`npm`, and `docker` (with Compose plugin) are installed on your local server.
2. In your GitHub repository, go to **Settings → Actions → Runners → New self-hosted runner** (Linux x64) and run the provided `./config.sh` commands on your local server.
3. Install and start the runner as a background service so it stays online:
   ```bash
   sudo ./svc.sh install
   sudo ./svc.sh start
   ```

---

## Project Structure

```text
sound-broadcast/
├── docker-compose.yml
├── README.md
├── backend/
│   ├── Dockerfile
│   ├── pyproject.toml
│   └── app/
│       ├── main.py        # FastAPI app, REST routes, /ws/{room_id}/{role}, YouTube search
│       ├── manager.py     # RoomManager, P2P signaling, authoritative MediaState
│       └── schemas.py     # Pydantic v2 models
└── frontend/
    ├── Dockerfile
    ├── nginx.conf         # Nginx SPA + /api & /ws WebSocket proxy
    └── src/
        ├── components/    # LandingView, RoomView, TelemetryBar, reactbits/
        ├── hooks/         # useRoomSync, useWebRtcP2P, useWakeLock
        ├── lib/           # mediaParser, platformCatalog, platformThemes, spotifyAuth
        └── players/       # Unified PlayerAdapter implementations
```
