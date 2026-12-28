# SoundSync Frontend

Multi-device synchronized audio & media playback + optional WebRTC P2P live audio streaming.

## Development

```bash
npm install
npm run dev -- --host
```

By default, the frontend connects to `http://<current-hostname>:8000` (and `ws://<current-hostname>:8000`), so phones on the same Wi-Fi network can scan the Host QR code and connect automatically. To override the backend URL, set `VITE_BACKEND_URL` in `.env`:

```env
VITE_BACKEND_URL=http://192.168.1.50:8000
```

## Optional: Spotify Web Playback SDK

By default, Spotify links use the **Spotify iFrame Embed API** (no login required, though unlogged/non-Premium browsers only get short preview clips and limited seeking).

To enable full-track playback via the **Spotify Web Playback SDK**, configure PKCE OAuth in `.env`:

```env
VITE_SPOTIFY_CLIENT_ID=your_spotify_client_id
VITE_SPOTIFY_REDIRECT_URI=http://127.0.0.1:5173/
```

> **Important Spotify Requirements:**
> - Redirect URIs **must** use `http://127.0.0.1` or `https://` (`localhost` is rejected by Spotify's OAuth rules).
> - Every user connecting with the Spotify SDK needs a **Spotify Premium** account and must be added to your app's **User Management allowlist** while your Spotify Developer app is in Personal / Development Mode.
