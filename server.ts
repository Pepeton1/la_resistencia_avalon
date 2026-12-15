import express from 'express';
import http from 'node:http';
import path from 'node:path';
import fs from 'node:fs';
import { WebSocketServer, WebSocket } from 'ws';
import {
  addOrReconnectPlayer,
  advanceQuestRevealStep,
  castTeamVote,
  confirmPlayerRole,
  createRoom,
  enterConfiguration,
  executeAssassination,
  finalizeQuestOutcome,
  finalizeVoteReveal,
  forceStartFromReveal,
  getPrivateKnowledge,
  getPublicRoomState,
  ladyChooseTarget,
  ladyFinishInspection,
  leaveGamePlayer,
  removeLobbyPlayer,
  revealTeamVotes,
  selectActiveQuest,
  selectQuestAndTeam,
  startGameAssignRoles,
  submitQuestCard,
  triggerNewGameKeepLobby,
  triggerRematch,
  updateSettings,
} from './server/gameEngine.ts';
import type { InternalRoom } from './server/gameEngine.ts';
import { loadRoomsSnapshot, saveRoomsSnapshot } from './server/persistence.ts';
import type { GameSettings } from './src/shared/avalon.ts';

interface ClientMeta {
  ws: WebSocket;
  role: 'tv' | 'player';
  roomCode: string;
  playerId?: string;
  isAlive: boolean;
}

const PORT = Number(process.env.PORT) || 3000;
const IS_PROD =
  process.argv.includes('--prod') ||
  (!process.argv.includes('--dev') &&
    (process.env.NODE_ENV === 'production' ||
      fs.existsSync(path.resolve(process.cwd(), 'dist', 'index.html'))));

const rooms = new Map<string, InternalRoom>();
const clients = new Set<ClientMeta>();
const roomTimers = new Map<string, ReturnType<typeof setTimeout>>();

function clearRoomTimer(roomCode: string): void {
  const existing = roomTimers.get(roomCode);
  if (existing) {
    clearTimeout(existing);
    roomTimers.delete(roomCode);
  }
}

function persistRooms(): void {
  const obj: Record<string, InternalRoom> = {};
  rooms.forEach((room, code) => {
    obj[code] = room;
  });
  saveRoomsSnapshot(obj);
}

function sendJson(ws: WebSocket, payload: unknown): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

function broadcastRoom(roomCode: string): void {
  const room = rooms.get(roomCode);
  if (!room) return;
  const publicState = getPublicRoomState(room);

  clients.forEach((client) => {
    if (client.roomCode !== roomCode) return;
    sendJson(client.ws, { type: 'room:state', state: publicState });
    if (client.role === 'player' && client.playerId) {
      const priv = getPrivateKnowledge(room, client.playerId);
      if (priv) {
        sendJson(client.ws, { type: 'player:private', knowledge: priv });
      }
      // Also send private Lady of the Lake loyalty view if this player is the holder on step holder_view_result
      if (
        room.phase === 'LADY_OF_LAKE' &&
        room.ladyOfLake &&
        room.ladyOfLake.holderId === client.playerId &&
        room.ladyOfLake.step === 'holder_view_result' &&
        room.ladyOfLake.passedLoyalty
      ) {
        const target = room.players.find((p) => p.id === room.ladyOfLake?.targetId);
        sendJson(client.ws, {
          type: 'lady:result',
          targetName: target?.name ?? '',
          loyalty: room.ladyOfLake.passedLoyalty,
        });
      }
    }
  });
}

function scheduleVoteSequence(roomCode: string): void {
  clearRoomTimer(roomCode);
  const room = rooms.get(roomCode);
  if (!room || room.phase !== 'VOTE_SUSPENSE') return;

  const t = setTimeout(() => {
    const r = rooms.get(roomCode);
    if (!r || r.phase !== 'VOTE_SUSPENSE') return;
    revealTeamVotes(r);
    persistRooms();
    broadcastRoom(roomCode);

    const t2 = setTimeout(() => {
      const r2 = rooms.get(roomCode);
      if (!r2 || r2.phase !== 'VOTE_REVEAL') return;
      finalizeVoteReveal(r2);
      persistRooms();
      broadcastRoom(roomCode);
    }, 7000);
    roomTimers.set(roomCode, t2);
  }, 1200);

  roomTimers.set(roomCode, t);
}

function scheduleQuestRevealSequence(roomCode: string): void {
  clearRoomTimer(roomCode);
  const room = rooms.get(roomCode);
  if (!room || room.phase !== 'QUEST_REVEAL') return;

  const stepNext = () => {
    const r = rooms.get(roomCode);
    if (!r || r.phase !== 'QUEST_REVEAL') return;
    const status = advanceQuestRevealStep(r);
    persistRooms();
    broadcastRoom(roomCode);

    if (status === 'stepped') {
      const t = setTimeout(stepNext, 1600);
      roomTimers.set(roomCode, t);
    } else if (status === 'outcome_ready') {
      const t = setTimeout(() => {
        const r2 = rooms.get(roomCode);
        if (!r2 || r2.phase !== 'QUEST_REVEAL') return;
        finalizeQuestOutcome(r2);
        persistRooms();
        broadcastRoom(roomCode);
      }, 4200);
      roomTimers.set(roomCode, t);
    }
  };

  const t = setTimeout(stepNext, 1400);
  roomTimers.set(roomCode, t);
}

// Restore rooms from local persistence snapshot
function restorePersistedRooms(): void {
  const saved = loadRoomsSnapshot<InternalRoom>();
  const cutoff = Date.now() - 12 * 60 * 60 * 1000;
  Object.values(saved).forEach((room) => {
    if (!room || !room.roomCode || (room.updatedAt && room.updatedAt < cutoff)) return;
    room.players.forEach((p) => {
      p.connected = false;
    });
    rooms.set(room.roomCode, room);

    if (room.phase === 'VOTE_SUSPENSE') {
      scheduleVoteSequence(room.roomCode);
    } else if (room.phase === 'VOTE_REVEAL') {
      const remaining = Math.max(800, (room.voteRevealEndsAt ?? Date.now()) - Date.now());
      const t = setTimeout(() => {
        const r = rooms.get(room.roomCode);
        if (r && r.phase === 'VOTE_REVEAL') {
          finalizeVoteReveal(r);
          persistRooms();
          broadcastRoom(room.roomCode);
        }
      }, remaining);
      roomTimers.set(room.roomCode, t);
    } else if (room.phase === 'QUEST_REVEAL') {
      scheduleQuestRevealSequence(room.roomCode);
    }
  });
}

restorePersistedRooms();

// Cleanup expired rooms hourly
setInterval(() => {
  const cutoff = Date.now() - 12 * 60 * 60 * 1000;
  let removed = false;
  rooms.forEach((room, code) => {
    if (room.updatedAt < cutoff) {
      clearRoomTimer(code);
      rooms.delete(code);
      removed = true;
    }
  });
  if (removed) persistRooms();
}, 60 * 60 * 1000);

async function bootstrap() {
  const app = express();
  app.use(express.json());

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, rooms: rooms.size });
  });

  app.get('/api/rooms', (_req, res) => {
    const activeRooms: Array<{ roomCode: string; playerCount: number; updatedAt: number }> = [];
    rooms.forEach((room) => {
      if (room.phase === 'LOBBY') {
        activeRooms.push({
          roomCode: room.roomCode,
          playerCount: room.players.length,
          updatedAt: room.updatedAt,
        });
      }
    });
    activeRooms.sort((a, b) => b.updatedAt - a.updatedAt);
    res.json({ rooms: activeRooms });
  });

  app.post('/api/rooms', (_req, res) => {
    const existingCodes = new Set(rooms.keys());
    const room = createRoom(existingCodes);
    rooms.set(room.roomCode, room);
    persistRooms();
    res.json({ roomCode: room.roomCode, password: room.password });
  });

  const server = http.createServer(app);
  const wss = new WebSocketServer({ server, path: '/ws' });

  wss.on('connection', (ws) => {
    let meta: ClientMeta | null = null;

    ws.on('pong', () => {
      if (meta) meta.isAlive = true;
    });

    ws.on('message', (raw) => {
      let msg: Record<string, unknown>;
      try {
        msg = JSON.parse(String(raw)) as Record<string, unknown>;
      } catch {
        return;
      }

      const type = String(msg.type || '');
      if (type === 'ping') {
        if (meta) meta.isAlive = true;
        sendJson(ws, { type: 'pong', ts: Date.now() });
        return;
      }

      const roomCode = String(msg.roomCode || '').trim().toUpperCase();
      const room = rooms.get(roomCode);

      if (type === 'tv:join') {
        if (!room) {
          sendJson(ws, { type: 'error', code: 'ROOM_NOT_FOUND', message: 'La sala no existe o fue cerrada.' });
          return;
        }
        if (meta) clients.delete(meta);
        meta = { ws, role: 'tv', roomCode, isAlive: true };
        clients.add(meta);
        sendJson(ws, { type: 'room:state', state: getPublicRoomState(room) });
        return;
      }

      if (type === 'player:join' || type === 'player:reconnect') {
        if (!room) {
          sendJson(ws, { type: 'error', code: 'ROOM_NOT_FOUND', message: 'La sala ya no existe o fue cerrada.' });
          return;
        }
        const playerToken = typeof msg.playerToken === 'string' ? msg.playerToken : undefined;
        const name = typeof msg.name === 'string' ? msg.name : '';
        const password = typeof msg.password === 'string' ? msg.password.trim() : '';
        const viaQr = msg.viaQr === true;

        const hasTokenMatch = playerToken && room.players.some((p) => p.token === playerToken);
        if (!hasTokenMatch && !viaQr && password !== room.password) {
          sendJson(ws, {
            type: 'error',
            code: 'INVALID_PASSWORD',
            message: 'Contraseña incorrecta. Verifica el código mostrado en la Smart TV.',
          });
          return;
        }

        const result = addOrReconnectPlayer(room, name, playerToken);
        if (result.error || !result.player) {
          sendJson(ws, {
            type: 'error',
            code: 'JOIN_FAILED',
            message: result.error ?? 'No fue posible unirse a la sala.',
          });
          return;
        }

        if (meta) clients.delete(meta);
        meta = {
          ws,
          role: 'player',
          roomCode,
          playerId: result.player.id,
          isAlive: true,
        };
        clients.add(meta);

        sendJson(ws, {
          type: 'player:joined',
          roomCode,
          playerId: result.player.id,
          playerToken: result.player.token,
          playerName: result.player.name,
        });
        persistRooms();
        broadcastRoom(roomCode);
        return;
      }

      if (!room) {
        sendJson(ws, { type: 'error', code: 'ROOM_NOT_FOUND', message: 'Sala no encontrada.' });
        return;
      }

      // Host or TV authorization check for room-level actions
      const isAuthorizedTvOrHost = () => {
        if (!meta || meta.roomCode !== roomCode) return false;
        if (meta.role === 'tv') return true;
        if (meta.role === 'player' && meta.playerId) {
          const p = room.players.find((pl) => pl.id === meta?.playerId);
          return !!p?.isHost;
        }
        return false;
      };

      switch (type) {
        case 'tv:remove_player': {
          if (!isAuthorizedTvOrHost()) return;
          const targetId = String(msg.playerId || '');
          if (removeLobbyPlayer(room, targetId)) {
            clients.forEach((c) => {
              if (c.roomCode === roomCode && c.playerId === targetId) {
                sendJson(c.ws, { type: 'player:kicked' });
                clients.delete(c);
              }
            });
            persistRooms();
            broadcastRoom(roomCode);
          }
          break;
        }

        case 'room:enter_config': {
          if (!isAuthorizedTvOrHost()) return;
          const res = enterConfiguration(room);
          if (!res.ok) {
            sendJson(ws, { type: 'error', message: res.error });
            return;
          }
          persistRooms();
          broadcastRoom(roomCode);
          break;
        }

        case 'room:update_settings': {
          if (!isAuthorizedTvOrHost()) return;
          const settings = (msg.settings ?? {}) as Partial<GameSettings>;
          if (updateSettings(room, settings)) {
            persistRooms();
            broadcastRoom(roomCode);
          }
          break;
        }

        case 'room:start_game': {
          if (!isAuthorizedTvOrHost()) return;
          const res = startGameAssignRoles(room);
          if (!res.ok) {
            sendJson(ws, { type: 'error', message: res.error });
            return;
          }
          persistRooms();
          broadcastRoom(roomCode);
          break;
        }

        case 'player:confirm_role': {
          const pid = meta?.playerId;
          if (!pid) return;
          if (confirmPlayerRole(room, pid)) {
            persistRooms();
            broadcastRoom(roomCode);
          }
          break;
        }

        case 'room:force_start_from_reveal': {
          if (!isAuthorizedTvOrHost()) return;
          if (forceStartFromReveal(room)) {
            persistRooms();
            broadcastRoom(roomCode);
          }
          break;
        }

        case 'leader:select_quest': {
          const pid = meta?.playerId;
          if (!pid) return;
          const questNumber = typeof msg.questNumber === 'number' ? msg.questNumber : 0;
          const res = selectActiveQuest(room, pid, questNumber);
          if (!res.ok) {
            sendJson(ws, { type: 'error', message: res.error });
            return;
          }
          persistRooms();
          broadcastRoom(roomCode);
          break;
        }

        case 'leader:propose_team': {
          const pid = meta?.playerId;
          if (!pid) return;
          const questNumber =
            typeof msg.questNumber === 'number' ? msg.questNumber : null;
          const teamIds = Array.isArray(msg.teamIds)
            ? msg.teamIds.map(String)
            : [];
          const res = selectQuestAndTeam(room, pid, questNumber, teamIds);
          if (!res.ok) {
            sendJson(ws, { type: 'error', message: res.error });
            return;
          }
          persistRooms();
          broadcastRoom(roomCode);
          break;
        }

        case 'player:cast_vote': {
          const pid = meta?.playerId;
          if (!pid) return;
          const vote = msg.vote === 'approve' ? 'approve' : 'reject';
          const res = castTeamVote(room, pid, vote);
          if (!res.ok) {
            sendJson(ws, { type: 'error', message: res.error });
            return;
          }
          persistRooms();
          broadcastRoom(roomCode);
          if (res.allVoted) {
            scheduleVoteSequence(roomCode);
          }
          break;
        }

        case 'room:skip_vote_reveal': {
          if (!isAuthorizedTvOrHost()) return;
          if (room.phase === 'VOTE_REVEAL') {
            clearRoomTimer(roomCode);
            finalizeVoteReveal(room);
            persistRooms();
            broadcastRoom(roomCode);
          }
          break;
        }

        case 'player:submit_quest': {
          const pid = meta?.playerId;
          if (!pid) return;
          const card = msg.card === 'fail' ? 'fail' : 'success';
          const res = submitQuestCard(room, pid, card);
          if (!res.ok) {
            sendJson(ws, { type: 'error', message: res.error });
            return;
          }
          persistRooms();
          broadcastRoom(roomCode);
          if (res.allSubmitted) {
            scheduleQuestRevealSequence(roomCode);
          }
          break;
        }

        case 'lady:choose_target': {
          const pid = meta?.playerId;
          if (!pid) return;
          const targetId = String(msg.targetId || '');
          const res = ladyChooseTarget(room, pid, targetId);
          if (!res.ok) {
            sendJson(ws, { type: 'error', message: res.error });
            return;
          }
          persistRooms();
          broadcastRoom(roomCode);
          break;
        }

        case 'lady:finish': {
          const pid = meta?.playerId;
          if (!pid) return;
          const res = ladyFinishInspection(room, pid);
          if (!res.ok) {
            sendJson(ws, { type: 'error', message: res.error });
            return;
          }
          persistRooms();
          broadcastRoom(roomCode);
          break;
        }

        case 'assassin:execute': {
          const pid = meta?.playerId;
          if (!pid) return;
          const targetId = String(msg.targetId || '');
          const res = executeAssassination(room, pid, targetId);
          if (!res.ok) {
            sendJson(ws, { type: 'error', message: res.error });
            return;
          }
          persistRooms();
          broadcastRoom(roomCode);
          break;
        }

        case 'room:rematch': {
          if (!isAuthorizedTvOrHost()) return;
          clearRoomTimer(roomCode);
          const res = triggerRematch(room);
          if (!res.ok) {
            sendJson(ws, { type: 'error', message: res.error });
            return;
          }
          persistRooms();
          broadcastRoom(roomCode);
          break;
        }

        case 'room:new_game': {
          if (!isAuthorizedTvOrHost()) return;
          clearRoomTimer(roomCode);
          triggerNewGameKeepLobby(room);
          persistRooms();
          broadcastRoom(roomCode);
          break;
        }

        case 'player:leave': {
          const pid = meta?.playerId;
          if (!pid) return;
          if (leaveGamePlayer(room, pid)) {
            if (meta) clients.delete(meta);
            meta = null;
            sendJson(ws, { type: 'player:left' });
            persistRooms();
            broadcastRoom(roomCode);
          }
          break;
        }

        case 'room:close': {
          if (!isAuthorizedTvOrHost()) return;
          clearRoomTimer(roomCode);
          clients.forEach((c) => {
            if (c.roomCode === roomCode) {
              sendJson(c.ws, { type: 'room:closed' });
              clients.delete(c);
            }
          });
          rooms.delete(roomCode);
          persistRooms();
          break;
        }
      }
    });

    ws.on('close', () => {
      if (!meta) return;
      clients.delete(meta);
      if (meta.role === 'player' && meta.playerId) {
        const r = rooms.get(meta.roomCode);
        // Only mark disconnected if no other active socket belongs to the same player
        const stillConnected = Array.from(clients).some(
          (c) => c.roomCode === meta?.roomCode && c.playerId === meta?.playerId,
        );
        if (r && !stillConnected) {
          const p = r.players.find((pl) => pl.id === meta?.playerId);
          if (p) {
            p.connected = false;
            r.updatedAt = Date.now();
            persistRooms();
            broadcastRoom(meta.roomCode);
          }
        }
      }
      meta = null;
    });
  });

  // WebSocket heartbeat to detect silent mobile screen-off drops quickly
  const heartbeatInterval = setInterval(() => {
    clients.forEach((client) => {
      if (!client.isAlive) {
        client.ws.terminate();
        return;
      }
      client.isAlive = false;
      if (client.ws.readyState === WebSocket.OPEN) {
        client.ws.ping();
      }
    });
  }, 15000);

  wss.on('close', () => clearInterval(heartbeatInterval));

  if (!IS_PROD) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(`AVALON server listening on http://0.0.0.0:${PORT} (prod=${IS_PROD})`);
  });
}

bootstrap();
