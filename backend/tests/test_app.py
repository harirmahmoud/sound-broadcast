from contextlib import ExitStack
import json
from unittest.mock import AsyncMock, MagicMock, patch

from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect

from app.main import app


client = TestClient(app)


def test_health_and_cors() -> None:
    resp = client.get("/health", headers={"Origin": "http://192.168.1.50:5173"})
    assert resp.status_code == 200
    assert resp.json() == {"status": "ok"}
    assert resp.headers.get("access-control-allow-origin") == "*"


def test_create_and_get_room_status() -> None:
    created = client.post("/api/rooms")
    assert created.status_code == 200
    room_id = created.json()["room_id"]
    assert len(room_id) == 6
    assert room_id.isupper() and room_id.isalnum()

    status_resp = client.get(f"/api/rooms/{room_id}")
    assert status_resp.status_code == 200
    assert status_resp.json() == {
        "exists": True,
        "host_connected": False,
        "listener_count": 0,
        "max_listeners": 6,
    }

    missing_resp = client.get("/api/rooms/ZZZZZZ")
    assert missing_resp.status_code == 200
    assert missing_resp.json()["exists"] is False


def test_room_media_endpoint() -> None:
    assert client.get("/api/rooms/NOPE99/media").status_code == 404

    room_id = client.post("/api/rooms").json()["room_id"]
    resp = client.get(f"/api/rooms/{room_id}/media")
    assert resp.status_code == 200
    assert resp.json() is None


def test_websocket_invalid_role_and_duplicate_host() -> None:
    room_id = client.post("/api/rooms").json()["room_id"]

    with client.websocket_connect(f"/ws/{room_id}/invalid") as ws:
        try:
            ws.receive_text()
            assert False, "Expected close code 4000"
        except WebSocketDisconnect as exc:
            assert exc.code == 4000

    with client.websocket_connect(f"/ws/{room_id}/host"):
        with client.websocket_connect(f"/ws/{room_id}/host") as host2:
            try:
                host2.receive_text()
                assert False, "Expected close code 4001"
            except WebSocketDisconnect as exc:
                assert exc.code == 4001


def test_websocket_max_listeners_enforced() -> None:
    room_id = client.post("/api/rooms").json()["room_id"]

    with ExitStack() as stack:
        for _ in range(6):
            ws = stack.enter_context(
                client.websocket_connect(f"/ws/{room_id}/listener")
            )
            assert ws.receive_json()["type"] == "welcome"

        with client.websocket_connect(f"/ws/{room_id}/listener") as extra:
            try:
                extra.receive_text()
                assert False, "Expected close code 4002"
            except WebSocketDisconnect as exc:
                assert exc.code == 4002

    assert client.get(f"/api/rooms/{room_id}").json()["exists"] is False


def test_p2p_signaling_and_lifecycle() -> None:
    room_id = client.post("/api/rooms").json()["room_id"]

    with client.websocket_connect(f"/ws/{room_id}/listener") as l1:
        w1 = l1.receive_json()
        assert w1["type"] == "welcome"
        assert w1["host_connected"] is False
        assert w1["media_state"] is None
        cid1 = w1["client_id"]

        with client.websocket_connect(f"/ws/{room_id}/host") as host:
            assert host.receive_json() == {
                "type": "existing_clients",
                "client_ids": [cid1],
            }
            assert l1.receive_json() == {"type": "host_connected"}

            with client.websocket_connect(f"/ws/{room_id}/listener") as l2:
                w2 = l2.receive_json()
                assert w2["host_connected"] is True
                cid2 = w2["client_id"]
                assert host.receive_json() == {
                    "type": "client_joined",
                    "client_id": cid2,
                }

                host.send_json(
                    {"type": "offer", "target_id": cid1, "sdp": {"sdp": "v=0"}}
                )
                assert l1.receive_json() == {
                    "type": "offer",
                    "from_id": "host",
                    "sdp": {"sdp": "v=0"},
                }

                l1.send_json({"type": "answer", "sdp": {"sdp": "v=0"}})
                assert host.receive_json() == {
                    "type": "answer",
                    "from_id": cid1,
                    "sdp": {"sdp": "v=0"},
                }

                l2.send_json(
                    {"type": "ice_candidate", "candidate": {"candidate": "c1"}}
                )
                assert host.receive_json() == {
                    "type": "ice_candidate",
                    "from_id": cid2,
                    "candidate": {"candidate": "c1"},
                }

                l1.send_json({"type": "ping_sync", "client_time": 1000})
                pong = l1.receive_json()
                assert pong["type"] == "pong_sync"
                assert pong["client_time"] == 1000
                assert isinstance(pong["server_time"], int)

                host.send_json(
                    {"type": "broadcast_control", "action": "stream_started"}
                )
                assert l1.receive_json() == {
                    "type": "broadcast_control",
                    "action": "stream_started",
                }
                assert l2.receive_json() == {
                    "type": "broadcast_control",
                    "action": "stream_started",
                }

                l1.send_text("{bad-json")
                assert l1.receive_json()["type"] == "error"

            assert host.receive_json() == {
                "type": "client_left",
                "client_id": cid2,
            }

        assert l1.receive_json() == {"type": "host_disconnected"}

    assert client.get(f"/api/rooms/{room_id}").json()["exists"] is False


def test_synchronized_media_commands_and_late_joiner() -> None:
    room_id = client.post("/api/rooms").json()["room_id"]

    with client.websocket_connect(f"/ws/{room_id}/host") as host:
        with client.websocket_connect(f"/ws/{room_id}/listener") as l1:
            assert l1.receive_json()["type"] == "welcome"
            assert host.receive_json()["type"] == "client_joined"

            l1.send_json({"type": "media_command", "action": "play"})
            assert l1.receive_json() == {
                "type": "error",
                "detail": "Only host can control media",
            }

            host.send_json(
                {
                    "type": "media_command",
                    "action": "load",
                    "provider": "youtube",
                    "media_id": "jfKfPfyJRdk",
                    "position_sec": 5.0,
                    "is_playing": True,
                }
            )
            h_upd = host.receive_json()
            l_upd = l1.receive_json()
            assert h_upd == l_upd
            assert h_upd["type"] == "media_state_update"
            assert h_upd["state"]["revision"] == 1
            assert h_upd["state"]["is_playing"] is True

            host.send_json(
                {
                    "type": "media_command",
                    "action": "heartbeat",
                    "position_sec": 8.2,
                }
            )
            h_hb = host.receive_json()
            l_hb = l1.receive_json()
            assert h_hb == l_hb
            assert h_hb["state"]["revision"] == 2
            assert h_hb["state"]["position_sec"] == 8.2

            rest_media = client.get(f"/api/rooms/{room_id}/media").json()
            assert rest_media == h_hb["state"]

            with client.websocket_connect(f"/ws/{room_id}/listener") as l2:
                w2 = l2.receive_json()
                assert w2["type"] == "welcome"
                assert w2["media_state"] == h_hb["state"]
                assert host.receive_json()["type"] == "client_joined"


def test_youtube_search_endpoint_mocked() -> None:
    fake_yt_data = {
        "contents": {
            "twoColumnSearchResultsRenderer": {
                "primaryContents": {
                    "sectionListRenderer": {
                        "contents": [
                            {
                                "itemSectionRenderer": {
                                    "contents": [
                                        {
                                            "videoRenderer": {
                                                "videoId": "jfKfPfyJRdk",
                                                "title": {
                                                    "runs": [{"text": "Lofi Radio"}]
                                                },
                                                "ownerText": {
                                                    "runs": [{"text": "Lofi Girl"}]
                                                },
                                                "lengthText": {
                                                    "simpleText": "LIVE"
                                                },
                                                "thumbnail": {
                                                    "thumbnails": [
                                                        {
                                                            "url": "https://i.ytimg.com/vi/jfKfPfyJRdk/hqdefault.jpg"
                                                        }
                                                    ]
                                                },
                                            }
                                        }
                                    ]
                                }
                            }
                        ]
                    }
                }
            }
        }
    }
    fake_html = f"<script>var ytInitialData = {json.dumps(fake_yt_data)};</script>"

    mock_resp = AsyncMock()
    mock_resp.status = 200
    mock_resp.text = AsyncMock(return_value=fake_html)

    mock_get_cm = MagicMock()
    mock_get_cm.__aenter__ = AsyncMock(return_value=mock_resp)
    mock_get_cm.__aexit__ = AsyncMock(return_value=None)

    mock_session = MagicMock()
    mock_session.get = MagicMock(return_value=mock_get_cm)

    mock_session_cm = MagicMock()
    mock_session_cm.__aenter__ = AsyncMock(return_value=mock_session)
    mock_session_cm.__aexit__ = AsyncMock(return_value=None)

    with patch("app.main.aiohttp.ClientSession", return_value=mock_session_cm):
        resp = client.get("/api/search/youtube", params={"q": "lofi"})

    assert resp.status_code == 200
    assert resp.json() == [
        {
            "video_id": "jfKfPfyJRdk",
            "title": "Lofi Radio",
            "channel": "Lofi Girl",
            "duration": "LIVE",
            "thumbnail": "https://i.ytimg.com/vi/jfKfPfyJRdk/hqdefault.jpg",
        }
    ]
