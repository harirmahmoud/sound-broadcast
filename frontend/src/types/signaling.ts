export type Role = 'host' | 'listener';

export type RoomMode = 'synced_media' | 'live_webrtc';

export type MediaProvider =
  | 'youtube'
  | 'soundcloud'
  | 'mixcloud'
  | 'vimeo'
  | 'twitch_vod'
  | 'direct_audio'
  | 'spotify_embed'
  | 'spotify_sdk';

export type MediaCommandAction = 'load' | 'play' | 'pause' | 'seek' | 'heartbeat';

export type BroadcastControlAction =
  | 'stream_started'
  | 'stream_stopped'
  | 'muted'
  | 'unmuted';

export interface MediaState {
  provider: MediaProvider;
  media_id: string;
  is_playing: boolean;
  position_sec: number;
  server_time_ms: number;
  playback_rate: number;
  revision: number;
}

export interface RoomStatus {
  exists: boolean;
  host_connected: boolean;
  listener_count: number;
  max_listeners: number;
}

export interface WelcomeMessage {
  type: 'welcome';
  client_id: string;
  host_connected: boolean;
  media_state: MediaState | null;
}

export interface ClientJoinedMessage {
  type: 'client_joined';
  client_id: string;
}

export interface ClientLeftMessage {
  type: 'client_left';
  client_id: string;
}

export interface ExistingClientsMessage {
  type: 'existing_clients';
  client_ids: string[];
}

export interface HostConnectedMessage {
  type: 'host_connected';
}

export interface HostDisconnectedMessage {
  type: 'host_disconnected';
}

export interface PongSyncMessage {
  type: 'pong_sync';
  client_time: number;
  server_time: number;
}

export interface MediaStateUpdateMessage {
  type: 'media_state_update';
  state: MediaState;
}

export interface BroadcastControlEventMessage {
  type: 'broadcast_control';
  action: BroadcastControlAction;
}

export interface OfferEventMessage {
  type: 'offer';
  from_id: string;
  sdp: RTCSessionDescriptionInit | string;
}

export interface AnswerEventMessage {
  type: 'answer';
  from_id: string;
  sdp: RTCSessionDescriptionInit | string;
}

export interface IceCandidateEventMessage {
  type: 'ice_candidate';
  from_id: string;
  candidate: RTCIceCandidateInit | string | null;
}

export interface ErrorEventMessage {
  type: 'error';
  detail: unknown;
}

export type ServerMessage =
  | WelcomeMessage
  | ClientJoinedMessage
  | ClientLeftMessage
  | ExistingClientsMessage
  | HostConnectedMessage
  | HostDisconnectedMessage
  | PongSyncMessage
  | MediaStateUpdateMessage
  | BroadcastControlEventMessage
  | OfferEventMessage
  | AnswerEventMessage
  | IceCandidateEventMessage
  | ErrorEventMessage;
