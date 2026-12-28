import { useEffect, useState } from 'react';
import { LandingView } from './components/LandingView';
import { RoomView } from './components/RoomView';
import { handleSpotifyCallbackIfPresent } from './lib/spotifyAuth';
import type { Role } from './types/signaling';

export function App() {
  const [session, setSession] = useState<{ roomId: string; role: Role } | null>(
    () => {
      const params = new URLSearchParams(window.location.search);
      const roomParam = params.get('room')?.trim().toUpperCase();
      if (roomParam && roomParam.length === 6) {
        return { roomId: roomParam, role: 'listener' };
      }
      return null;
    }
  );

  useEffect(() => {
    void handleSpotifyCallbackIfPresent();
  }, []);

  if (!session) {
    return (
      <LandingView
        onEnterRoom={(roomId, role) => setSession({ roomId, role })}
      />
    );
  }

  return (
    <RoomView
      roomId={session.roomId}
      role={session.role}
      onLeave={() => {
        const url = new URL(window.location.href);
        url.searchParams.delete('room');
        window.history.replaceState({}, document.title, url.toString());
        setSession(null);
      }}
    />
  );
}

export default App;
