import { useCallback, useEffect, useRef, useState } from 'react';
import type { Role, ServerMessage } from '../types/signaling';

const ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun1.l.google.com:19302' },
];

interface UseWebRtcP2POptions {
  role: Role;
  sendJson: (payload: Record<string, unknown>) => void;
  volume0to100: number;
}

export function useWebRtcP2P({ role, sendJson, volume0to100 }: UseWebRtcP2POptions) {
  const [isStreaming, setIsStreaming] = useState(false);
  const [isMuted, setIsMuted] = useState(false);
  const [remoteStatus, setRemoteStatus] = useState<string>('Waiting for host stream');
  const [peerCount, setPeerCount] = useState(0);

  const peersRef = useRef<Map<string, RTCPeerConnection>>(new Map());
  const pendingIceRef = useRef<Map<string, RTCIceCandidateInit[]>>(new Map());
  const knownClientIdsRef = useRef<Set<string>>(new Set());
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const remoteAudioRef = useRef<HTMLAudioElement | null>(null);

  const updatePeerCount = useCallback(() => {
    setPeerCount(peersRef.current.size);
  }, []);

  const flushPendingIce = useCallback(async (peerKey: string, pc: RTCPeerConnection) => {
    const queued = pendingIceRef.current.get(peerKey);
    if (!queued || queued.length === 0) return;
    pendingIceRef.current.delete(peerKey);
    for (const candidate of queued) {
      try {
        await pc.addIceCandidate(new RTCIceCandidate(candidate));
      } catch {
        // Ignore stale candidate
      }
    }
  }, []);

  const createHostPeer = useCallback(
    async (targetId: string) => {
      if (!localStreamRef.current) return;
      peersRef.current.get(targetId)?.close();
      pendingIceRef.current.delete(targetId);

      const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
      peersRef.current.set(targetId, pc);
      updatePeerCount();

      for (const track of localStreamRef.current.getAudioTracks()) {
        pc.addTrack(track, localStreamRef.current);
      }

      pc.onicecandidate = (event) => {
        if (event.candidate) {
          sendJson({
            type: 'ice_candidate',
            target_id: targetId,
            candidate: event.candidate.toJSON(),
          });
        }
      };

      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      sendJson({
        type: 'offer',
        target_id: targetId,
        sdp: pc.localDescription?.toJSON(),
      });
    },
    [sendJson, updatePeerCount]
  );

  const startHostStream = useCallback(
    async (source: 'mic' | 'display') => {
      if (!navigator.mediaDevices) {
        throw new Error(
          'Live mic/tab broadcasting requires HTTPS (or localhost) on mobile browsers. Use Synced Media mode on HTTP, or open via HTTPS.'
        );
      }

      const stream =
        source === 'mic'
          ? await navigator.mediaDevices.getUserMedia({ audio: true })
          : await navigator.mediaDevices.getDisplayMedia({
              audio: true,
              video: true,
            });

      // Keep only audio tracks for P2P audio broadcast
      stream.getVideoTracks().forEach((t) => t.stop());
      if (stream.getAudioTracks().length === 0) {
        throw new Error(
          'No audio track captured. In the browser picker, select a Browser Tab and check "Also share tab audio".'
        );
      }

      localStreamRef.current = stream;
      setIsStreaming(true);
      setIsMuted(false);
      sendJson({ type: 'broadcast_control', action: 'stream_started' });

      // Connect to any listeners already waiting in the room
      for (const cid of knownClientIdsRef.current) {
        await createHostPeer(cid);
      }
    },
    [createHostPeer, sendJson]
  );

  const stopHostStream = useCallback(() => {
    localStreamRef.current?.getTracks().forEach((t) => t.stop());
    localStreamRef.current = null;
    peersRef.current.forEach((pc) => pc.close());
    peersRef.current.clear();
    pendingIceRef.current.clear();
    updatePeerCount();
    setIsStreaming(false);
    sendJson({ type: 'broadcast_control', action: 'stream_stopped' });
  }, [sendJson, updatePeerCount]);

  const toggleMute = useCallback(() => {
    const stream = localStreamRef.current;
    if (!stream) return;
    const nextMuted = !isMuted;
    stream.getAudioTracks().forEach((t) => {
      t.enabled = !nextMuted;
    });
    setIsMuted(nextMuted);
    sendJson({
      type: 'broadcast_control',
      action: nextMuted ? 'muted' : 'unmuted',
    });
  }, [isMuted, sendJson]);

  const handleSignalingMessage = useCallback(
    async (msg: ServerMessage) => {
      if (role === 'host') {
        if (msg.type === 'existing_clients') {
          for (const cid of msg.client_ids) {
            knownClientIdsRef.current.add(cid);
            if (localStreamRef.current) {
              await createHostPeer(cid);
            }
          }
        } else if (msg.type === 'client_joined') {
          knownClientIdsRef.current.add(msg.client_id);
          if (localStreamRef.current) {
            await createHostPeer(msg.client_id);
          }
        } else if (msg.type === 'client_left') {
          knownClientIdsRef.current.delete(msg.client_id);
          peersRef.current.get(msg.client_id)?.close();
          peersRef.current.delete(msg.client_id);
          pendingIceRef.current.delete(msg.client_id);
          updatePeerCount();
        } else if (msg.type === 'answer') {
          const pc = peersRef.current.get(msg.from_id);
          if (pc && typeof msg.sdp !== 'string') {
            await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
            await flushPendingIce(msg.from_id, pc);
          }
        } else if (msg.type === 'ice_candidate') {
          const pc = peersRef.current.get(msg.from_id);
          if (pc && msg.candidate && typeof msg.candidate !== 'string') {
            if (pc.remoteDescription) {
              await pc.addIceCandidate(new RTCIceCandidate(msg.candidate));
            } else {
              const list = pendingIceRef.current.get(msg.from_id) ?? [];
              list.push(msg.candidate);
              pendingIceRef.current.set(msg.from_id, list);
            }
          }
        }
      } else {
        // Listener
        if (msg.type === 'offer') {
          peersRef.current.get('host')?.close();
          pendingIceRef.current.delete('host');

          const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
          peersRef.current.set('host', pc);
          updatePeerCount();
          setRemoteStatus('Connecting live audio...');

          pc.ontrack = (event) => {
            const stream = event.streams[0] ?? new MediaStream([event.track]);
            remoteStreamRef.current = stream;
            if (remoteAudioRef.current) {
              remoteAudioRef.current.srcObject = stream;
              void remoteAudioRef.current.play().catch(() => {});
            }
            setRemoteStatus('Receiving live audio');
          };

          pc.oniceconnectionstatechange = () => {
            const state = pc.iceConnectionState;
            if (state === 'connected' || state === 'completed') {
              setRemoteStatus('Receiving live audio');
            } else if (state === 'failed' || state === 'disconnected') {
              setRemoteStatus(`Connection ${state} (check Wi-Fi/firewall)`);
            }
          };

          pc.onicecandidate = (event) => {
            if (event.candidate) {
              sendJson({
                type: 'ice_candidate',
                candidate: event.candidate.toJSON(),
              });
            }
          };

          if (typeof msg.sdp !== 'string') {
            await pc.setRemoteDescription(new RTCSessionDescription(msg.sdp));
            await flushPendingIce('host', pc);
            const answer = await pc.createAnswer();
            await pc.setLocalDescription(answer);
            sendJson({
              type: 'answer',
              sdp: pc.localDescription?.toJSON(),
            });
          }
        } else if (msg.type === 'ice_candidate') {
          const pc = peersRef.current.get('host');
          if (pc && msg.candidate && typeof msg.candidate !== 'string') {
            if (pc.remoteDescription) {
              await pc.addIceCandidate(new RTCIceCandidate(msg.candidate));
            } else {
              const list = pendingIceRef.current.get('host') ?? [];
              list.push(msg.candidate);
              pendingIceRef.current.set('host', list);
            }
          }
        } else if (msg.type === 'broadcast_control') {
          setRemoteStatus(`Host: ${msg.action.replace('_', ' ')}`);
        } else if (msg.type === 'host_disconnected') {
          peersRef.current.get('host')?.close();
          peersRef.current.delete('host');
          pendingIceRef.current.delete('host');
          remoteStreamRef.current = null;
          updatePeerCount();
          setRemoteStatus('Host disconnected');
        }
      }
    },
    [createHostPeer, flushPendingIce, role, sendJson, updatePeerCount]
  );

  useEffect(() => {
    if (remoteAudioRef.current) {
      remoteAudioRef.current.volume = Math.max(0, Math.min(1, volume0to100 / 100));
    }
  }, [volume0to100]);

  useEffect(() => {
    return () => {
      localStreamRef.current?.getTracks().forEach((t) => t.stop());
      peersRef.current.forEach((pc) => pc.close());
      peersRef.current.clear();
      pendingIceRef.current.clear();
    };
  }, []);

  const attachRemoteAudioRef = useCallback(
    (el: HTMLAudioElement | null) => {
      remoteAudioRef.current = el;
      if (el) {
        el.volume = Math.max(0, Math.min(1, volume0to100 / 100));
        if (remoteStreamRef.current && el.srcObject !== remoteStreamRef.current) {
          el.srcObject = remoteStreamRef.current;
          void el.play().catch(() => {});
        }
      }
    },
    [volume0to100]
  );

  return {
    isStreaming,
    isMuted,
    remoteStatus,
    peerCount,
    remoteAudioRef,
    attachRemoteAudioRef,
    startHostStream,
    stopHostStream,
    toggleMute,
    handleSignalingMessage,
  };
}
