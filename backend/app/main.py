import json
import os
import re
import urllib.parse

import aiohttp
from fastapi import FastAPI, HTTPException, Query, WebSocket, WebSocketDisconnect, status
from fastapi.middleware.cors import CORSMiddleware

from app.manager import RoomManager
from app.schemas import (
    CreateRoomResponse,
    HealthResponse,
    MediaState,
    RoomStatusResponse,
    YouTubeSearchResult,
)

MAX_LISTENERS_PER_ROOM = int(os.getenv("MAX_LISTENERS_PER_ROOM", "6"))

app = FastAPI(title="Sound Broadcast P2P Signaling API", version="0.1.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

room_manager = RoomManager(max_listeners_per_room=MAX_LISTENERS_PER_ROOM)


@app.get("/health", response_model=HealthResponse)
async def health_check() -> HealthResponse:
    """Health check endpoint."""
    return HealthResponse(status="ok")


@app.post("/api/rooms", response_model=CreateRoomResponse)
async def create_room() -> CreateRoomResponse:
    """Create a new empty room with a unique 6-character uppercase code."""
    return CreateRoomResponse(room_id=room_manager.create_room())


@app.get("/api/rooms/{room_id}", response_model=RoomStatusResponse)
async def get_room_status(room_id: str) -> RoomStatusResponse:
    """Return room existence, host connection state, and listener counts."""
    return room_manager.get_room_status(room_id)


@app.get("/api/rooms/{room_id}/media", response_model=MediaState | None)
async def get_room_media(room_id: str) -> MediaState | None:
    """Return the room's current synchronized media state, or 404 if missing."""
    exists, media_state = room_manager.get_room_media(room_id)
    if not exists:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Room not found",
        )
    return media_state


@app.get("/api/search/youtube", response_model=list[YouTubeSearchResult])
async def search_youtube(
    q: str = Query(..., min_length=1, max_length=120),
) -> list[YouTubeSearchResult]:
    """Search YouTube videos without requiring an API key."""
    encoded = urllib.parse.quote_plus(q.strip())
    url = f"https://www.youtube.com/results?search_query={encoded}"
    headers = {
        "User-Agent": (
            "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 "
            "(KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36"
        ),
        "Accept-Language": "en-US,en;q=0.9",
    }

    try:
        async with aiohttp.ClientSession() as session:
            async with session.get(
                url, headers=headers, timeout=aiohttp.ClientTimeout(total=8)
            ) as resp:
                if resp.status != 200:
                    raise HTTPException(
                        status_code=status.HTTP_502_BAD_GATEWAY,
                        detail=f"YouTube search returned status {resp.status}",
                    )
                html = await resp.text()
    except HTTPException:
        raise
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"YouTube search failed: {exc}",
        ) from exc

    match = re.search(r"var ytInitialData = (\{.*?\});</script>", html)
    if not match:
        return []

    try:
        data = json.loads(match.group(1))
        sections = data["contents"]["twoColumnSearchResultsRenderer"][
            "primaryContents"
        ]["sectionListRenderer"]["contents"]
    except (KeyError, json.JSONDecodeError, TypeError):
        return []

    results: list[YouTubeSearchResult] = []
    for section in sections:
        items = section.get("itemSectionRenderer", {}).get("contents", [])
        for item in items:
            video = item.get("videoRenderer")
            if not video or not video.get("videoId"):
                continue
            title_runs = video.get("title", {}).get("runs", [])
            title = title_runs[0].get("text", "") if title_runs else ""
            if not title:
                continue
            owner_runs = video.get("ownerText", {}).get("runs", [])
            channel = owner_runs[0].get("text", "") if owner_runs else ""
            duration = video.get("lengthText", {}).get("simpleText", "")
            thumbs = video.get("thumbnail", {}).get("thumbnails", [])
            thumbnail = thumbs[-1].get("url", "") if thumbs else ""

            results.append(
                YouTubeSearchResult(
                    video_id=video["videoId"],
                    title=title,
                    channel=channel,
                    duration=duration,
                    thumbnail=thumbnail,
                )
            )
            if len(results) >= 10:
                return results

    return results


@app.websocket("/ws/{room_id}/{role}")
async def signaling_websocket(
    websocket: WebSocket, room_id: str, role: str
) -> None:
    """WebSocket endpoint for P2P WebRTC signaling and clock sync."""
    if role not in ("host", "listener"):
        await websocket.accept()
        await websocket.close(code=4000, reason="Invalid role")
        return

    client_id: str | None = None
    registered = False

    if role == "host":
        registered = await room_manager.connect_host(room_id, websocket)
    else:
        client_id = await room_manager.connect_listener(room_id, websocket)
        registered = client_id is not None

    if not registered:
        return

    try:
        while True:
            raw_data = await websocket.receive_text()
            await room_manager.handle_message(
                room_id=room_id,
                role=role,
                sender_ws=websocket,
                raw_data=raw_data,
                client_id=client_id,
            )
    except WebSocketDisconnect:
        pass
    finally:
        await room_manager.disconnect(
            room_id=room_id, role=role, client_id=client_id
        )
