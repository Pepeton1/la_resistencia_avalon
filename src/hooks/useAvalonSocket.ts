import { useCallback, useEffect, useRef, useState } from 'react';
import type { Loyalty, PrivatePlayerKnowledge, PublicRoomState } from '../shared/avalon';

export type WsStatus = 'connecting' | 'connected' | 'reconnecting' | 'disconnected';

export interface StoredSession {
  mode: 'tv' | 'player';
  roomCode: string;
  playerToken?: string;
  playerId?: string;
  playerName?: string;
}

const SESSION_KEY = 'avalon_session_v1';

export function loadStoredSession(): StoredSession | null {
  try {
    const raw = localStorage.getItem(SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredSession;
    if (!parsed || !parsed.roomCode || !parsed.mode) return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveStoredSession(session: StoredSession | null): void {
  try {
    if (!session) {
      localStorage.removeItem(SESSION_KEY);
    } else {
      localStorage.setItem(SESSION_KEY, JSON.stringify(session));
    }
  } catch {
    // ignore storage quota errors
  }
}

export function useAvalonSocket() {
  const wsRef = useRef<WebSocket | null>(null);
  const sessionRef = useRef<StoredSession | null>(loadStoredSession());
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const pingTimerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const pendingQueueRef = useRef<string[]>([]);
  const manualCloseRef = useRef(false);

  const [wsStatus, setWsStatus] = useState<WsStatus>('connecting');
  const [roomState, setRoomState] = useState<PublicRoomState | null>(null);
  const roomStateRef = useRef<PublicRoomState | null>(null);
  const [sessionMode, setSessionMode] = useState<'tv' | 'player' | null>(
    sessionRef.current?.mode ?? null,
  );
  const [privateKnowledge, setPrivateKnowledge] = useState<PrivatePlayerKnowledge | null>(null);
  const [ladyResult, setLadyResult] = useState<{ targetName: string; loyalty: Loyalty } | null>(null);
  const [playerId, setPlayerId] = useState<string | null>(sessionRef.current?.playerId ?? null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [roomClosedNotice, setRoomClosedNotice] = useState<boolean>(false);

  const clearError = useCallback(() => setErrorMsg(null), []);
  const clearLadyResult = useCallback(() => setLadyResult(null), []);

  const send = useCallback((payload: Record<string, unknown>) => {
    const serialized = JSON.stringify(payload);
    const sock = wsRef.current;
    if (sock && sock.readyState === WebSocket.OPEN) {
      sock.send(serialized);
      return true;
    }
    pendingQueueRef.current.push(serialized);
    return false;
  }, []);

  const syncCurrentSession = useCallback((sock: WebSocket) => {
    const sess = sessionRef.current;
    if (!sess) return;
    if (sess.mode === 'tv') {
      sock.send(JSON.stringify({ type: 'tv:join', roomCode: sess.roomCode }));
    } else if (sess.mode === 'player' && sess.playerToken) {
      sock.send(
        JSON.stringify({
          type: 'player:reconnect',
          roomCode: sess.roomCode,
          playerToken: sess.playerToken,
          name: sess.playerName ?? '',
        }),
      );
    }
  }, []);

  const connect = useCallback(() => {
    if (reconnectTimerRef.current) {
      clearTimeout(reconnectTimerRef.current);
      reconnectTimerRef.current = null;
    }
    if (
      wsRef.current &&
      (wsRef.current.readyState === WebSocket.OPEN ||
        wsRef.current.readyState === WebSocket.CONNECTING)
    ) {
      return;
    }

    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const url = `${protocol}//${window.location.host}/ws`;
    setWsStatus((prev) => (prev === 'connected' ? 'connected' : 'reconnecting'));

    const sock = new WebSocket(url);
    wsRef.current = sock;

    sock.onopen = () => {
      setWsStatus('connected');
      syncCurrentSession(sock);
      while (pendingQueueRef.current.length > 0 && sock.readyState === WebSocket.OPEN) {
        const msg = pendingQueueRef.current.shift();
        if (msg) sock.send(msg);
      }
      if (pingTimerRef.current) clearInterval(pingTimerRef.current);
      pingTimerRef.current = setInterval(() => {
        if (sock.readyState === WebSocket.OPEN) {
          sock.send(JSON.stringify({ type: 'ping' }));
        }
      }, 12000);
    };

    sock.onmessage = (event) => {
      let data: Record<string, unknown>;
      try {
        data = JSON.parse(String(event.data)) as Record<string, unknown>;
      } catch {
        return;
      }

      const type = String(data.type || '');
      switch (type) {
        case 'pong':
          break;
        case 'room:state': {
          const nextState = data.state as PublicRoomState;
          roomStateRef.current = nextState;
          setRoomState(nextState);
          if (nextState.phase === 'LOBBY' || nextState.phase === 'CONFIGURING') {
            setPrivateKnowledge(null);
            setLadyResult(null);
          }
          break;
        }
        case 'player:joined': {
          const nextSess: StoredSession = {
            mode: 'player',
            roomCode: String(data.roomCode),
            playerId: String(data.playerId),
            playerToken: String(data.playerToken),
            playerName: String(data.playerName),
          };
          sessionRef.current = nextSess;
          saveStoredSession(nextSess);
          setSessionMode('player');
          setPlayerId(nextSess.playerId ?? null);
          setErrorMsg(null);
          setRoomClosedNotice(false);
          break;
        }
        case 'player:private': {
          setPrivateKnowledge(data.knowledge as PrivatePlayerKnowledge);
          break;
        }
        case 'lady:result': {
          setLadyResult({
            targetName: String(data.targetName || ''),
            loyalty: (data.loyalty === 'MORDRED' ? 'MORDRED' : 'ARTHUR') as Loyalty,
          });
          break;
        }
        case 'player:kicked':
        case 'player:left':
        case 'room:closed': {
          sessionRef.current = null;
          saveStoredSession(null);
          roomStateRef.current = null;
          setSessionMode(null);
          setRoomState(null);
          setPrivateKnowledge(null);
          setLadyResult(null);
          setPlayerId(null);
          if (type === 'room:closed' || type === 'player:kicked') {
            setRoomClosedNotice(true);
          }
          break;
        }
        case 'error': {
          const code = String(data.code || '');
          const message = String(data.message || 'Ocurrió un error.');
          setErrorMsg(message);
          if (code === 'ROOM_NOT_FOUND' || code === 'JOIN_FAILED') {
            if (sessionRef.current && !roomStateRef.current) {
              sessionRef.current = null;
              saveStoredSession(null);
              setSessionMode(null);
              setPlayerId(null);
            }
          }
          break;
        }
      }
    };

    sock.onclose = () => {
      if (pingTimerRef.current) {
        clearInterval(pingTimerRef.current);
        pingTimerRef.current = null;
      }
      wsRef.current = null;
      if (!manualCloseRef.current) {
        setWsStatus('reconnecting');
        reconnectTimerRef.current = setTimeout(() => {
          connect();
        }, 1200);
      } else {
        setWsStatus('disconnected');
      }
    };

    sock.onerror = () => {
      // onclose handles reconnect
    };
  }, [syncCurrentSession]);

  useEffect(() => {
    manualCloseRef.current = false;
    connect();

    const handleVisibility = () => {
      if (document.visibilityState === 'visible') {
        if (!wsRef.current || wsRef.current.readyState !== WebSocket.OPEN) {
          connect();
        } else {
          wsRef.current.send(JSON.stringify({ type: 'ping' }));
          syncCurrentSession(wsRef.current);
        }
      }
    };

    const handleOnline = () => {
      connect();
    };

    document.addEventListener('visibilitychange', handleVisibility);
    window.addEventListener('online', handleOnline);

    return () => {
      manualCloseRef.current = true;
      document.removeEventListener('visibilitychange', handleVisibility);
      window.removeEventListener('online', handleOnline);
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
      if (pingTimerRef.current) clearInterval(pingTimerRef.current);
      if (wsRef.current) wsRef.current.close();
    };
  }, [connect, syncCurrentSession]);

  const joinAsTv = useCallback(
    (roomCode: string) => {
      const upper = roomCode.trim().toUpperCase();
      const sess: StoredSession = { mode: 'tv', roomCode: upper };
      sessionRef.current = sess;
      saveStoredSession(sess);
      setSessionMode('tv');
      setRoomClosedNotice(false);
      setErrorMsg(null);
      if (!send({ type: 'tv:join', roomCode: upper })) {
        connect();
      }
    },
    [connect, send],
  );

  const joinAsPlayer = useCallback(
    (params: { roomCode: string; name: string; password?: string; viaQr?: boolean }) => {
      const upper = params.roomCode.trim().toUpperCase();
      setRoomClosedNotice(false);
      setErrorMsg(null);
      const existingToken =
        sessionRef.current?.roomCode === upper ? sessionRef.current?.playerToken : undefined;
      send({
        type: 'player:join',
        roomCode: upper,
        name: params.name.trim(),
        password: params.password?.trim() ?? '',
        viaQr: !!params.viaQr,
        playerToken: existingToken,
      });
    },
    [send],
  );

  const clearSessionLocal = useCallback(() => {
    sessionRef.current = null;
    saveStoredSession(null);
    roomStateRef.current = null;
    setSessionMode(null);
    setRoomState(null);
    setPrivateKnowledge(null);
    setLadyResult(null);
    setPlayerId(null);
    setErrorMsg(null);
    setRoomClosedNotice(false);
  }, []);

  return {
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
  };
}
