from dataclasses import dataclass, field
import json
import logging
import secrets
import string
import time
from typing import Any
import uuid

from fastapi import WebSocket, WebSocketDisconnect
from pydantic import TypeAdapter, ValidationError

from app.schemas import (
    AnswerMessage,
    BroadcastControlMessage,
    IceCandidateMessage,
    IncomingSignalingMessage,
    MediaCommandMessage,
    MediaState,
    OfferMessage,
    PingSyncMessage,
    Role,
    RoomStatusResponse,
)

logger = logging.getLogger(__name__)

ROOM_CODE_ALPHABET = string.ascii_uppercase + string.digits
ROOM_CODE_LENGTH = 6
_INCOMING_ADAPTER: TypeAdapter[Any] = TypeAdapter(IncomingSignalingMessage)


@dataclass
class RoomState:
    """In-memory state for a single broadcast room."""

    room_id: str
    host: WebSocket | None = None
    listeners: dict[str, WebSocket] = field(default_factory=dict)
    media_state: MediaState | None = None
    media_revision: int = 0

    @property
    def is_empty(self) -> bool:
        return self.host is None and not self.listeners


class RoomManager:
    """Manages active broadcast rooms, WebSocket connections, and P2P signaling."""

    def __init__(self, max_listeners_per_room: int = 6) -> None:
        self.max_listeners_per_room = max_listeners_per_room
        self._rooms: dict[str, RoomState] = {}

    @staticmethod
    def normalize_room_id(room_id: str) -> str:
        return room_id.strip().upper()

    def create_room(self) -> str:
        """Create an empty room with a unique 6-character uppercase code."""
        while True:
            room_id = "".join(
                secrets.choice(ROOM_CODE_ALPHABET) for _ in range(ROOM_CODE_LENGTH)
            )
            if room_id not in self._rooms:
                self._rooms[room_id] = RoomState(room_id=room_id)
                return room_id

    def get_room_status(self, room_id: str) -> RoomStatusResponse:
        """Return current room existence, host status, and listener counts."""
        normalized = self.normalize_room_id(room_id)
        room = self._rooms.get(normalized)
        if room is None:
            return RoomStatusResponse(
                exists=False,
                host_connected=False,
                listener_count=0,
                max_listeners=self.max_listeners_per_room,
            )
        return RoomStatusResponse(
            exists=True,
            host_connected=room.host is not None,
            listener_count=len(room.listeners),
            max_listeners=self.max_listeners_per_room,
        )

    def get_room_media(self, room_id: str) -> tuple[bool, MediaState | None]:
        """Return (room_exists, current_media_state) for a room."""
        normalized = self.normalize_room_id(room_id)
        room = self._rooms.get(normalized)
        if room is None:
            return False, None
        return True, room.media_state

    def _get_or_create_room(self, room_id: str) -> RoomState:
        normalized = self.normalize_room_id(room_id)
        if normalized not in self._rooms:
            self._rooms[normalized] = RoomState(room_id=normalized)
        return self._rooms[normalized]

    def _cleanup_room_if_empty(self, room_id: str) -> None:
        room = self._rooms.get(room_id)
        if room is not None and room.is_empty:
            self._rooms.pop(room_id, None)

    async def _safe_send(self, websocket: WebSocket, payload: dict[str, Any]) -> bool:
        """Send JSON to a WebSocket without raising on dead/closed connections."""
        try:
            await websocket.send_json(payload)
            return True
        except (WebSocketDisconnect, RuntimeError, Exception) as exc:
            logger.debug("WebSocket send failed: %s", exc)
            return False

    async def _broadcast_to_listeners(
        self, room: RoomState, payload: dict[str, Any]
    ) -> None:
        """Broadcast a JSON payload to all listeners, pruning any dead sockets."""
        dead_clients: list[str] = []
        for client_id, ws in list(room.listeners.items()):
            sent = await self._safe_send(ws, payload)
            if not sent:
                dead_clients.append(client_id)

        for client_id in dead_clients:
            room.listeners.pop(client_id, None)
            if room.host is not None:
                await self._safe_send(
                    room.host, {"type": "client_left", "client_id": client_id}
                )

    async def connect_host(self, room_id: str, websocket: WebSocket) -> bool:
        """Accept and register a host WebSocket, or close with 4001 if occupied."""
        normalized = self.normalize_room_id(room_id)
        room = self._get_or_create_room(normalized)
        await websocket.accept()

        if room.host is not None:
            await websocket.close(code=4001, reason="Host already connected")
            return False

        room.host = websocket
        if room.listeners:
            await self._safe_send(
                websocket,
                {
                    "type": "existing_clients",
                    "client_ids": list(room.listeners.keys()),
                },
            )
            await self._broadcast_to_listeners(room, {"type": "host_connected"})
        return True

    async def connect_listener(
        self, room_id: str, websocket: WebSocket
    ) -> str | None:
        """Accept and register a listener WebSocket, or close with 4002 if full."""
        normalized = self.normalize_room_id(room_id)
        room = self._get_or_create_room(normalized)
        await websocket.accept()

        if len(room.listeners) >= self.max_listeners_per_room:
            await websocket.close(code=4002, reason="Room is full")
            self._cleanup_room_if_empty(normalized)
            return None

        client_id = str(uuid.uuid4())
        room.listeners[client_id] = websocket

        await self._safe_send(
            websocket,
            {
                "type": "welcome",
                "client_id": client_id,
                "host_connected": room.host is not None,
                "media_state": (
                    room.media_state.model_dump() if room.media_state else None
                ),
            },
        )

        if room.host is not None:
            await self._safe_send(
                room.host,
                {"type": "client_joined", "client_id": client_id},
            )

        return client_id

    async def disconnect(
        self, room_id: str, role: Role, client_id: str | None = None
    ) -> None:
        """Remove a disconnected host or listener and notify peers."""
        normalized = self.normalize_room_id(room_id)
        room = self._rooms.get(normalized)
        if room is None:
            return

        if role == "host":
            room.host = None
            await self._broadcast_to_listeners(room, {"type": "host_disconnected"})
        elif role == "listener" and client_id is not None:
            removed = room.listeners.pop(client_id, None)
            if removed is not None and room.host is not None:
                await self._safe_send(
                    room.host, {"type": "client_left", "client_id": client_id}
                )

        self._cleanup_room_if_empty(normalized)

    async def handle_message(
        self,
        room_id: str,
        role: Role,
        sender_ws: WebSocket,
        raw_data: str,
        client_id: str | None = None,
    ) -> None:
        """Parse, validate, and route an incoming WebSocket signaling message."""
        normalized = self.normalize_room_id(room_id)
        room = self._rooms.get(normalized)
        if room is None:
            return

        try:
            payload = json.loads(raw_data)
        except json.JSONDecodeError:
            await self._safe_send(
                sender_ws, {"type": "error", "detail": "Invalid JSON payload"}
            )
            return

        try:
            message = _INCOMING_ADAPTER.validate_python(payload)
        except ValidationError as exc:
            await self._safe_send(
                sender_ws, {"type": "error", "detail": exc.errors(include_url=False)}
            )
            return

        if isinstance(message, PingSyncMessage):
            await self._safe_send(
                sender_ws,
                {
                    "type": "pong_sync",
                    "client_time": message.client_time,
                    "server_time": int(time.time() * 1000),
                },
            )
            return

        if isinstance(message, OfferMessage):
            if role != "host":
                await self._safe_send(
                    sender_ws,
                    {"type": "error", "detail": "Only host can send offer"},
                )
                return
            target_ws = room.listeners.get(message.target_id)
            if target_ws is not None:
                await self._safe_send(
                    target_ws,
                    {"type": "offer", "from_id": "host", "sdp": message.sdp},
                )
            return

        if isinstance(message, AnswerMessage):
            if role != "listener" or client_id is None:
                await self._safe_send(
                    sender_ws,
                    {"type": "error", "detail": "Only listener can send answer"},
                )
                return
            if room.host is not None:
                await self._safe_send(
                    room.host,
                    {"type": "answer", "from_id": client_id, "sdp": message.sdp},
                )
            return

        if isinstance(message, IceCandidateMessage):
            if role == "host":
                if not message.target_id:
                    await self._safe_send(
                        sender_ws,
                        {
                            "type": "error",
                            "detail": "target_id is required for host ice_candidate",
                        },
                    )
                    return
                target_ws = room.listeners.get(message.target_id)
                if target_ws is not None:
                    await self._safe_send(
                        target_ws,
                        {
                            "type": "ice_candidate",
                            "from_id": "host",
                            "candidate": message.candidate,
                        },
                    )
            else:
                if client_id is not None and room.host is not None:
                    await self._safe_send(
                        room.host,
                        {
                            "type": "ice_candidate",
                            "from_id": client_id,
                            "candidate": message.candidate,
                        },
                    )
            return

        if isinstance(message, BroadcastControlMessage):
            if role != "host":
                await self._safe_send(
                    sender_ws,
                    {
                        "type": "error",
                        "detail": "Only host can send broadcast_control",
                    },
                )
                return
            await self._broadcast_to_listeners(
                room,
                {"type": "broadcast_control", "action": message.action},
            )
            return

        if isinstance(message, MediaCommandMessage):
            await self._handle_media_command(room, role, sender_ws, message)

    async def _handle_media_command(
        self,
        room: RoomState,
        role: Role,
        sender_ws: WebSocket,
        message: MediaCommandMessage,
    ) -> None:
        """Validate, stamp, persist, and broadcast a host media_command."""
        if role != "host":
            await self._safe_send(
                sender_ws,
                {"type": "error", "detail": "Only host can control media"},
            )
            return

        current = room.media_state

        if message.action == "load":
            if not message.provider or not message.media_id:
                await self._safe_send(
                    sender_ws,
                    {
                        "type": "error",
                        "detail": "provider and media_id are required for load",
                    },
                )
                return
            provider = message.provider
            media_id = message.media_id
            is_playing = message.is_playing if message.is_playing is not None else False
            position_sec = (
                message.position_sec if message.position_sec is not None else 0.0
            )
            playback_rate = (
                message.playback_rate if message.playback_rate is not None else 1.0
            )
        else:
            if current is None and (not message.provider or not message.media_id):
                await self._safe_send(
                    sender_ws,
                    {"type": "error", "detail": "No media loaded in room"},
                )
                return
            provider = message.provider or current.provider  # type: ignore[union-attr]
            media_id = message.media_id or current.media_id  # type: ignore[union-attr]
            position_sec = (
                message.position_sec
                if message.position_sec is not None
                else (current.position_sec if current else 0.0)
            )
            playback_rate = (
                message.playback_rate
                if message.playback_rate is not None
                else (current.playback_rate if current else 1.0)
            )
            if message.action == "play":
                is_playing = True
            elif message.action == "pause":
                is_playing = False
            elif message.action == "seek":
                is_playing = (
                    message.is_playing
                    if message.is_playing is not None
                    else (current.is_playing if current else False)
                )
            else:  # heartbeat
                is_playing = (
                    message.is_playing
                    if message.is_playing is not None
                    else (current.is_playing if current else True)
                )

        room.media_revision += 1
        room.media_state = MediaState(
            provider=provider,
            media_id=media_id,
            is_playing=is_playing,
            position_sec=position_sec,
            server_time_ms=int(time.time() * 1000),
            playback_rate=playback_rate,
            revision=room.media_revision,
        )

        outbound = {
            "type": "media_state_update",
            "state": room.media_state.model_dump(),
        }
        await self._safe_send(sender_ws, outbound)
        await self._broadcast_to_listeners(room, outbound)
