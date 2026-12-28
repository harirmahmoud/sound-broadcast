from typing import Annotated, Any, Literal, Union

from pydantic import BaseModel, Field

Role = Literal["host", "listener"]
BroadcastControlAction = Literal[
    "stream_started",
    "stream_stopped",
    "muted",
    "unmuted",
]
MediaProvider = Literal[
    "youtube",
    "soundcloud",
    "mixcloud",
    "vimeo",
    "twitch_vod",
    "direct_audio",
    "spotify_embed",
    "spotify_sdk",
]
MediaCommandAction = Literal["load", "play", "pause", "seek", "heartbeat"]


class HealthResponse(BaseModel):
    """Response model for the health check endpoint."""

    status: str = "ok"


class CreateRoomResponse(BaseModel):
    """Response model for room creation."""

    room_id: str = Field(..., min_length=6, max_length=6)


class RoomStatusResponse(BaseModel):
    """Response model for room state inspection."""

    exists: bool
    host_connected: bool
    listener_count: int = Field(..., ge=0)
    max_listeners: int = Field(..., ge=1)


class YouTubeSearchResult(BaseModel):
    """Single YouTube search result item."""

    video_id: str
    title: str
    channel: str = ""
    duration: str = ""
    thumbnail: str = ""


class MediaState(BaseModel):
    """Authoritative synchronized media playback state for a room."""

    provider: MediaProvider
    media_id: str = Field(..., min_length=1)
    is_playing: bool
    position_sec: float = Field(..., ge=0.0)
    server_time_ms: int
    playback_rate: float = Field(default=1.0, gt=0.0)
    revision: int = Field(..., ge=1)


# --- Incoming WebSocket Signaling Payloads ---


class OfferMessage(BaseModel):
    """Host-to-listener WebRTC SDP offer."""

    type: Literal["offer"]
    target_id: str = Field(..., min_length=1)
    sdp: dict[str, Any] | str


class AnswerMessage(BaseModel):
    """Listener-to-host WebRTC SDP answer."""

    type: Literal["answer"]
    sdp: dict[str, Any] | str


class IceCandidateMessage(BaseModel):
    """Bidirectional WebRTC ICE candidate exchange."""

    type: Literal["ice_candidate"]
    candidate: dict[str, Any] | str | None
    target_id: str | None = None


class PingSyncMessage(BaseModel):
    """Clock synchronization ping from any connected client."""

    type: Literal["ping_sync"]
    client_time: int | float


class BroadcastControlMessage(BaseModel):
    """Host-to-listeners broadcast state control event."""

    type: Literal["broadcast_control"]
    action: BroadcastControlAction


class MediaCommandMessage(BaseModel):
    """Host-only synchronized media playback command."""

    type: Literal["media_command"]
    action: MediaCommandAction
    provider: MediaProvider | None = None
    media_id: str | None = Field(default=None, min_length=1)
    is_playing: bool | None = None
    position_sec: float | None = Field(default=None, ge=0.0)
    playback_rate: float | None = Field(default=None, gt=0.0)


IncomingSignalingMessage = Annotated[
    Union[
        OfferMessage,
        AnswerMessage,
        IceCandidateMessage,
        PingSyncMessage,
        BroadcastControlMessage,
        MediaCommandMessage,
    ],
    Field(discriminator="type"),
]
