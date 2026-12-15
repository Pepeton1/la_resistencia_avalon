import { useEffect, useState } from 'react';
import { useRegisterSW } from 'virtual:pwa-register/react';
import { useAvalonSocket } from './hooks/useAvalonSocket';
import { HomeView } from './components/HomeView';
import { TVView } from './components/tv/TVView';
import { PlayerView } from './components/mobile/PlayerView';

function getRoomParamFromUrl(): string | null {
  try {
    const params = new URLSearchParams(window.location.search);
    const room = params.get('room');
    return room ? room.trim().toUpperCase() : null;
  } catch {
    return null;
  }
}

export default function App() {
  useRegisterSW({ immediate: true });

  const [initialQrRoom] = useState<string | null>(() => getRoomParamFromUrl());
  const {
    wsStatus,
    roomState,
    privateKnowledge,
    ladyResult,
    playerId,
    errorMsg,
    roomClosedNotice,
    sessionMode,
    clearError,
    clearLadyResult,
    joinAsTv,
    joinAsPlayer,
    clearSessionLocal,
    send,
  } = useAvalonSocket();

  // Strip ?room= from URL once joined so refreshing keeps session cleanly
  useEffect(() => {
    if (roomState && window.location.search.includes('room=')) {
      window.history.replaceState({}, '', '/');
    }
  }, [roomState]);

  if (roomState && sessionMode === 'tv') {
    return (
      <TVView
        room={roomState}
        wsStatus={wsStatus}
        onExitToHome={clearSessionLocal}
        send={send}
      />
    );
  }

  if (roomState && sessionMode === 'player' && playerId) {
    return (
      <PlayerView
        room={roomState}
        playerId={playerId}
        privateKnowledge={privateKnowledge}
        ladyResult={ladyResult}
        wsStatus={wsStatus}
        errorMsg={errorMsg}
        onClearError={clearError}
        onClearLadyResult={clearLadyResult}
        onLeaveLocal={clearSessionLocal}
        send={send}
      />
    );
  }

  return (
    <HomeView
      wsStatus={wsStatus}
      initialQrRoom={initialQrRoom}
      errorMsg={errorMsg}
      roomClosedNotice={roomClosedNotice}
      onClearError={clearError}
      onCreateTvRoom={joinAsTv}
      onJoinPlayer={joinAsPlayer}
    />
  );
}
