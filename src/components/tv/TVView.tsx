import React, { useEffect, useRef, useState } from 'react';
import QRCode from 'qrcode';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Clock,
  Maximize2,
  Minimize2,
  Power,
  RotateCcw,
  Trash2,
  Users,
  Volume2,
  VolumeX,
  WifiOff,
  Play,
} from 'lucide-react';
import { ASSETS } from '../../shared/avalon';
import type { PublicRoomState } from '../../shared/avalon';
import type { WsStatus } from '../../hooks/useAvalonSocket';
import { soundEngine } from '../../utils/sound';
import { ConnectionBadge } from '../ConnectionBadge';
import { PWAInstallButton } from '../PWAInstallButton';
import { RulesModal } from '../RulesModal';
import { GameConfigPanel } from '../GameConfigPanel';
import { BoardCanvas } from './BoardCanvas';

interface TVViewProps {
  room: PublicRoomState;
  wsStatus: WsStatus;
  onExitToHome: () => void;
  send: (payload: Record<string, unknown>) => boolean;
}

export const TVView: React.FC<TVViewProps> = ({ room, wsStatus, onExitToHome, send }) => {
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [muted, setMuted] = useState(false);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const [showRules, setShowRules] = useState(false);
  const [confirmClose, setConfirmClose] = useState(false);
  const [voteCountdown, setVoteCountdown] = useState(7);

  const prevPhaseRef = useRef(room.phase);
  const prevRevealStepRef = useRef(room.questRevealStep);

  const joinUrl = `${window.location.origin}/?room=${room.roomCode}`;

  useEffect(() => {
    QRCode.toDataURL(joinUrl, {
      width: 340,
      margin: 2,
      color: { dark: '#0B0F17', light: '#F8F4EA' },
    })
      .then((url) => setQrDataUrl(url))
      .catch(() => {});
  }, [joinUrl]);

  useEffect(() => {
    const onFsChange = () => setIsFullscreen(!!document.fullscreenElement);
    document.addEventListener('fullscreenchange', onFsChange);
    return () => document.removeEventListener('fullscreenchange', onFsChange);
  }, []);

  // Sound cues on phase transitions & quest card flips
  useEffect(() => {
    if (prevPhaseRef.current !== room.phase) {
      if (
        room.phase === 'TEAM_VOTE' ||
        room.phase === 'VOTE_REVEAL' ||
        room.phase === 'ASSASSINATION' ||
        room.phase === 'LADY_OF_LAKE'
      ) {
        soundEngine.playPhaseChime();
      }
      prevPhaseRef.current = room.phase;
    }

    if (room.phase === 'QUEST_REVEAL') {
      if (room.questRevealStep > prevRevealStepRef.current) {
        soundEngine.playCardFlip();
      }
      if (room.questOutcome === 'success' && prevRevealStepRef.current !== 999) {
        soundEngine.playSuccess();
        prevRevealStepRef.current = 999;
        return;
      }
      if (room.questOutcome === 'fail' && prevRevealStepRef.current !== 999) {
        soundEngine.playFail();
        prevRevealStepRef.current = 999;
        return;
      }
      prevRevealStepRef.current = room.questRevealStep;
    } else {
      prevRevealStepRef.current = 0;
    }
  }, [room.phase, room.questRevealStep, room.questOutcome]);

  // 7-second Vote Reveal countdown display
  useEffect(() => {
    if (room.phase !== 'VOTE_REVEAL' || !room.voteRevealEndsAt) {
      setVoteCountdown(7);
      return;
    }
    const update = () => {
      const rem = Math.max(0, Math.ceil(((room.voteRevealEndsAt ?? 0) - Date.now()) / 1000));
      setVoteCountdown(rem);
    };
    update();
    const timer = setInterval(update, 250);
    return () => clearInterval(timer);
  }, [room.phase, room.voteRevealEndsAt]);

  const toggleMute = () => {
    const next = !muted;
    soundEngine.muted = next;
    setMuted(next);
  };

  const toggleFullscreen = () => {
    if (!document.fullscreenElement) {
      document.documentElement.requestFullscreen?.().catch(() => {});
    } else {
      document.exitFullscreen?.().catch(() => {});
    }
  };

  const handleCloseGame = () => {
    send({ type: 'room:close', roomCode: room.roomCode });
    onExitToHome();
  };

  const disconnectedPlayers = room.players.filter((p) => !p.connected);
  const currentLeader = room.players[room.leaderIndex];
  const activeQuest = room.quests.find((q) => q.questNumber === room.activeQuestNumber);
  const isActiveGamePhase =
    room.phase !== 'LOBBY' && room.phase !== 'CONFIGURING' && room.phase !== 'GAME_OVER';

  // Background tint during Quest Reveal outcome
  const questRevealBg =
    room.phase === 'QUEST_REVEAL' && room.questOutcome === 'success'
      ? 'bg-gradient-to-br from-[#0A2247] via-[#123873] to-[#08152C]'
      : room.phase === 'QUEST_REVEAL' && room.questOutcome === 'fail'
        ? 'bg-gradient-to-br from-[#470A14] via-[#731222] to-[#26060B]'
        : 'bg-[#0B0F17]';

  // Phase status banner message
  const getPhaseHeadline = (): { title: string; subtitle: string } => {
    switch (room.phase) {
      case 'ROLE_REVEAL':
        return {
          title: 'Revelación Secreta de Identidades',
          subtitle:
            'Mantengan silencio. Cada jugador debe mantener presionada su carta en el celular y confirmar.',
        };
      case 'TEAM_SELECTION':
        return {
          title: `Turno de ${currentLeader?.name ?? 'Líder'}`,
          subtitle: activeQuest
            ? `El Líder elige ${activeQuest.requiredPlayers} jugadores para la Gesta ${activeQuest.questNumber}${
                activeQuest.failsRequired > 1 ? ' (requiere 2 fracasos)' : ''
              }.`
            : 'El Líder está eligiendo en su celular qué gesta intentar y su equipo.',
        };
      case 'TEAM_VOTE': {
        const votedCount = room.players.filter((p) => p.hasVoted).length;
        return {
          title: 'Votación del Equipo Propuesto',
          subtitle: `Debatan en grupo y emitan su voto en el celular (${votedCount}/${room.players.length} votos recibidos).`,
        };
      }
      case 'VOTE_SUSPENSE':
        return {
          title: 'Todos han votado',
          subtitle: 'Revelando las decisiones del Consejo…',
        };
      case 'VOTE_REVEAL':
        return {
          title: room.voteApproved ? '¡Equipo Aprobado!' : 'Equipo Rechazado',
          subtitle: `Continuando automáticamente en ${voteCountdown}s…`,
        };
      case 'QUEST_EXECUTION': {
        const teamCount = room.proposedTeamIds.length;
        const doneCount = room.players.filter(
          (p) => room.proposedTeamIds.includes(p.id) && p.hasSubmittedQuest,
        ).length;
        return {
          title: `Ejecución de la Gesta ${room.activeQuestNumber ?? ''}`,
          subtitle: `El equipo elegido decide en secreto el destino de la misión (${doneCount}/${teamCount} cartas enviadas).`,
        };
      }
      case 'LADY_OF_LAKE': {
        const holder = room.players.find((p) => p.id === room.ladyOfLake?.holderId);
        const target = room.players.find((p) => p.id === room.ladyOfLake?.targetId);
        if (room.ladyOfLake?.step === 'choose_target') {
          return {
            title: 'La Dama del Lago',
            subtitle: `${holder?.name ?? 'Portador'} debe elegir en su celular a un jugador para conocer su lealtad (Bien o Mal).`,
          };
        }
        return {
          title: 'La Dama del Lago',
          subtitle: `${holder?.name ?? 'Portador'} recibió la carta secreta de lealtad de ${target?.name ?? ''}.`,
        };
      }
      case 'ASSASSINATION': {
        return {
          title: '¡3 Gestas Exitosas! — El Tiro del Asesino',
          subtitle:
            'El Bien está a un paso de la victoria. Los esbirros debaten y el Asesino debe señalar a Merlín en su celular.',
        };
      }
      default:
        return { title: 'AVALON', subtitle: '' };
    }
  };

  const headline = getPhaseHeadline();

  return (
    <div
      className={`h-[100dvh] w-screen overflow-hidden flex flex-col transition-colors duration-700 ${questRevealBg}`}
    >
      {/* Top Bar — Discreet controls */}
      <header className="h-14 shrink-0 px-5 border-b border-white/10 bg-[#0B0F17]/80 backdrop-blur-md flex items-center justify-between gap-4 z-20">
        <div className="flex items-center gap-4 min-w-0">
          <img
            src={ASSETS.logo}
            alt="AVALON"
            referrerPolicy="no-referrer"
            className="h-8 w-auto object-contain shrink-0"
          />
          <div className="hidden sm:flex items-center gap-2 text-xs text-slate-300">
            <span>Sala</span>
            <span className="font-mono-tabular font-bold text-[#F5E6C4] text-sm tracking-wider">
              {room.roomCode}
            </span>
            <span className="text-slate-600">·</span>
            <span>Clave</span>
            <span className="font-mono-tabular font-bold text-[#C89B3C] text-sm">
              {room.password}
            </span>
            <span className="text-slate-600">·</span>
            <span className="tabular-nums">{room.players.length} jugadores</span>
          </div>
        </div>

        {/* Non-intrusive Reconnection Notice */}
        {isActiveGamePhase && disconnectedPlayers.length > 0 && (
          <div className="flex items-center gap-2 px-3 py-1 rounded-lg bg-amber-950/75 border border-amber-500/40 text-amber-200 text-xs font-medium">
            <WifiOff className="w-3.5 h-3.5 text-amber-400 shrink-0" />
            <span className="truncate max-w-[260px]">
              Esperando reconexión de {disconnectedPlayers.map((p) => p.name).join(', ')}
            </span>
          </div>
        )}

        <div className="flex items-center gap-2 shrink-0">
          <ConnectionBadge status={wsStatus} />

          <button
            type="button"
            onClick={() => setShowRules(true)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/10 bg-white/5 hover:bg-white/10 text-xs font-medium text-slate-200 cursor-pointer"
          >
            <BookOpen className="w-3.5 h-3.5 text-[#C89B3C]" />
            <span className="hidden md:inline">Reglas</span>
          </button>

          <button
            type="button"
            onClick={toggleMute}
            className="p-2 rounded-lg border border-white/10 bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white cursor-pointer"
            title={muted ? 'Activar sonido' : 'Silenciar sonido'}
            aria-label={muted ? 'Activar sonido' : 'Silenciar sonido'}
          >
            {muted ? <VolumeX className="w-4 h-4" /> : <Volume2 className="w-4 h-4" />}
          </button>

          <button
            type="button"
            onClick={toggleFullscreen}
            className="p-2 rounded-lg border border-white/10 bg-white/5 hover:bg-white/10 text-slate-300 hover:text-white cursor-pointer"
            title={isFullscreen ? 'Salir de pantalla completa' : 'Pantalla completa'}
            aria-label={isFullscreen ? 'Salir de pantalla completa' : 'Pantalla completa'}
          >
            {isFullscreen ? <Minimize2 className="w-4 h-4" /> : <Maximize2 className="w-4 h-4" />}
          </button>

          <PWAInstallButton compact />

          {/* Discreet Close Game button on every TV screen EXCEPT GAME_OVER */}
          {room.phase !== 'GAME_OVER' && (
            <button
              type="button"
              onClick={() => setConfirmClose(true)}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-rose-500/30 bg-rose-950/35 hover:bg-rose-900/50 text-xs font-medium text-rose-200 cursor-pointer"
            >
              <Power className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Cerrar partida</span>
            </button>
          )}
        </div>
      </header>

      {/* Main Stage */}
      <main className="flex-1 min-h-0 p-4 lg:p-5 flex flex-col">
        {/* 1. LOBBY */}
        {room.phase === 'LOBBY' && (
          <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch max-w-7xl w-full mx-auto">
            {/* QR & Room Code */}
            <div className="lg:col-span-5 rounded-2xl border border-[#C89B3C]/30 bg-[#121824]/95 p-6 flex flex-col items-center justify-center text-center shadow-2xl">
              <div className="text-xs font-semibold tracking-widest text-[#C89B3C] uppercase mb-2">
                Escanea con tu celular para unirte
              </div>

              <div className="p-3 rounded-2xl bg-[#F8F4EA] shadow-xl">
                {qrDataUrl ? (
                  <img
                    src={qrDataUrl}
                    alt={`QR de acceso a sala ${room.roomCode}`}
                    className="w-52 h-52 lg:w-60 lg:h-60 object-contain"
                  />
                ) : (
                  <div className="w-52 h-52 flex items-center justify-center text-slate-800 text-xs">
                    Generando QR…
                  </div>
                )}
              </div>

              <div className="mt-5 grid grid-cols-2 gap-4 w-full max-w-xs">
                <div className="rounded-xl border border-white/10 bg-[#0B0F17] p-3">
                  <div className="text-[11px] text-slate-400">Código de Sala</div>
                  <div className="font-mono-tabular text-2xl font-bold text-[#F5E6C4] tracking-widest mt-0.5">
                    {room.roomCode}
                  </div>
                </div>
                <div className="rounded-xl border border-white/10 bg-[#0B0F17] p-3">
                  <div className="text-[11px] text-slate-400">Contraseña Manual</div>
                  <div className="font-mono-tabular text-2xl font-bold text-[#C89B3C] tracking-widest mt-0.5">
                    {room.password}
                  </div>
                </div>
              </div>
              <p className="mt-3 text-xs text-slate-400 max-w-xs">
                Si escaneas el código QR entras directamente sin contraseña.
              </p>
            </div>

            {/* Connected Players List */}
            <div className="lg:col-span-7 rounded-2xl border border-white/10 bg-[#121824]/95 p-6 flex flex-col justify-between min-h-0 shadow-2xl">
              <div className="flex flex-col min-h-0 flex-1">
                <div className="flex items-center justify-between gap-3 mb-4">
                  <div className="flex items-center gap-2.5">
                    <Users className="w-5 h-5 text-[#C89B3C]" />
                    <h2 className="font-display text-xl font-bold text-[#F5E6C4]">
                      Caballeros en la Mesa
                    </h2>
                  </div>
                  <span className="font-mono-tabular text-sm font-semibold text-slate-300">
                    {room.players.length} / 10 (mínimo 5)
                  </span>
                </div>

                {room.players.length === 0 ? (
                  <div className="flex-1 flex flex-col items-center justify-center text-center border border-dashed border-white/10 rounded-xl p-6">
                    <p className="text-base text-slate-300 font-medium">
                      Esperando a que los jugadores escaneen el código QR…
                    </p>
                    <p className="text-xs text-slate-400 mt-1">
                      Se necesitan entre 5 y 10 jugadores para comenzar una partida de Ávalon.
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-2 gap-2.5 overflow-y-auto thin-scroll pr-1">
                    {room.players.map((p, idx) => (
                      <div
                        key={p.id}
                        className="flex items-center justify-between gap-2 px-3.5 py-2.5 rounded-xl border border-white/10 bg-[#171F30]"
                      >
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="font-mono-tabular text-xs font-bold text-[#C89B3C]">
                            #{idx + 1}
                          </span>
                          <span className="font-medium text-sm text-[#F5E6C4] truncate">
                            {p.name}
                          </span>
                          {p.isHost && (
                            <span className="text-[11px] text-amber-300 font-medium shrink-0">
                              Anfitrión
                            </span>
                          )}
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          {!p.connected && (
                            <WifiOff className="w-3.5 h-3.5 text-amber-400" />
                          )}
                          <button
                            type="button"
                            onClick={() =>
                              send({
                                type: 'tv:remove_player',
                                roomCode: room.roomCode,
                                playerId: p.id,
                              })
                            }
                            className="p-1.5 rounded-lg text-slate-400 hover:text-rose-400 hover:bg-rose-950/40 cursor-pointer"
                            title={`Quitar a ${p.name}`}
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div className="pt-4 mt-4 border-t border-white/10 flex items-center justify-between gap-4">
                <p className="text-xs text-slate-400">
                  {room.players.length < 5
                    ? `Faltan ${5 - room.players.length} jugadores más para habilitar la configuración.`
                    : 'Mesa lista. También el anfitrión puede iniciar desde su celular.'}
                </p>
                <button
                  type="button"
                  disabled={room.players.length < 5 || room.players.length > 10}
                  onClick={() => send({ type: 'room:enter_config', roomCode: room.roomCode })}
                  className="px-6 py-3 rounded-xl bg-[#C89B3C] hover:bg-[#D9AC4C] disabled:bg-slate-700 disabled:text-slate-400 text-[#0B0F17] font-display font-bold text-sm tracking-wide cursor-pointer disabled:cursor-not-allowed transition-colors whitespace-nowrap shrink-0"
                >
                  Configurar Partida
                </button>
              </div>
            </div>
          </div>
        )}

        {/* 2. CONFIGURING */}
        {room.phase === 'CONFIGURING' && (
          <div className="flex-1 min-h-0 max-w-6xl w-full mx-auto">
            <GameConfigPanel
              players={room.players}
              settings={room.settings}
              onUpdateSettings={(partial) =>
                send({ type: 'room:update_settings', roomCode: room.roomCode, settings: partial })
              }
              onStartGame={() => send({ type: 'room:start_game', roomCode: room.roomCode })}
            />
          </div>
        )}

        {/* 3. ROLE REVEAL */}
        {room.phase === 'ROLE_REVEAL' && (
          <div className="flex-1 min-h-0 max-w-6xl w-full mx-auto grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
            <div className="lg:col-span-5 flex flex-col items-center text-center">
              <div className="w-44 lg:w-52 aspect-[2/3] rounded-2xl overflow-hidden border-2 border-[#C89B3C]/60 shadow-[0_20px_50px_rgba(0,0,0,0.85)]">
                <img
                  src={ASSETS.cards.roleBack}
                  alt="Reverso de carta de identidad"
                  referrerPolicy="no-referrer"
                  className="w-full h-full object-cover"
                />
              </div>
              <h2 className="font-display text-2xl font-bold text-[#F5E6C4] mt-5">
                {headline.title}
              </h2>
              <p className="text-sm text-slate-300 mt-2 max-w-md">{headline.subtitle}</p>
            </div>

            <div className="lg:col-span-7 rounded-2xl border border-white/10 bg-[#121824]/95 p-6 flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <span className="font-display text-base font-bold text-[#F5E6C4]">
                  Confirmación de Jugadores
                </span>
                <span className="font-mono-tabular text-sm text-[#C89B3C] font-bold">
                  {room.players.filter((p) => p.roleConfirmed).length} / {room.players.length} listos
                </span>
              </div>

              <div className="grid grid-cols-2 gap-2.5">
                {room.players.map((p) => (
                  <div
                    key={p.id}
                    className={`flex items-center justify-between px-3.5 py-2.5 rounded-xl border ${
                      p.roleConfirmed
                        ? 'border-emerald-500/35 bg-emerald-950/30 text-emerald-100'
                        : 'border-white/10 bg-[#171F30] text-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="font-mono-tabular text-xs text-[#C89B3C]">
                        {p.turnOrder}.
                      </span>
                      <span className="text-sm font-medium truncate">{p.name}</span>
                    </div>
                    {p.roleConfirmed ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                    ) : (
                      <Clock className="w-4 h-4 text-slate-400 shrink-0" />
                    )}
                  </div>
                ))}
              </div>

              <div className="pt-2 flex justify-end">
                <button
                  type="button"
                  onClick={() =>
                    send({ type: 'room:force_start_from_reveal', roomCode: room.roomCode })
                  }
                  className="inline-flex items-center gap-2 px-4 py-2 rounded-xl border border-white/15 bg-white/5 hover:bg-white/10 text-xs font-semibold text-slate-200 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5 text-[#C89B3C]" />
                  <span>Avanzar a la Mesa Ahora</span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* 4. ACTIVE BOARD & GAMEPLAY */}
        {isActiveGamePhase && room.phase !== 'ROLE_REVEAL' && (
          <div className="flex-1 min-h-0 grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
            {/* Left Sidebar: Turn Order, Tokens & Votes */}
            <aside className="lg:col-span-4 rounded-2xl border border-white/10 bg-[#111723]/95 p-3.5 flex flex-col min-h-0">
              <div className="flex items-center justify-between mb-2.5 px-1">
                <h2 className="font-display text-sm font-bold text-[#F5E6C4]">
                  Orden de Turnos y Consejo
                </h2>
                <span className="text-xs text-slate-400 tabular-nums">
                  Rechazos: {room.consecutiveRejections}/5
                </span>
              </div>

              <div className="flex-1 min-h-0 flex flex-col gap-1.5 overflow-y-auto thin-scroll pr-1">
                {room.players.map((p, idx) => {
                  const isLeader = idx === room.leaderIndex;
                  const isOnTeam = room.proposedTeamIds.includes(p.id);
                  const hasLady = room.ladyOfLake?.holderId === p.id;
                  const voteReveal = room.voteReveals.find((v) => v.playerId === p.id);

                  return (
                    <div
                      key={p.id}
                      className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border transition-colors ${
                        isLeader
                          ? 'border-[#C89B3C]/65 bg-[#C89B3C]/12'
                          : isOnTeam
                            ? 'border-sky-400/45 bg-sky-950/30'
                            : 'border-white/10 bg-[#161E2E]/85'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        <span className="font-mono-tabular text-xs font-bold text-[#C89B3C] w-4">
                          {p.turnOrder}.
                        </span>
                        <span className="font-medium text-sm text-[#F5E6C4] truncate">
                          {p.name}
                        </span>
                        {!p.connected && (
                          <WifiOff
                            className="w-3.5 h-3.5 text-amber-400 shrink-0"
                            aria-label="Desconectado"
                          />
                        )}
                      </div>

                      <div className="flex items-center gap-1.5 shrink-0">
                        {hasLady && (
                          <img
                            src={ASSETS.tokens.ladyOfLake}
                            alt="Dama del Lago"
                            title="Portador de la Dama del Lago"
                            referrerPolicy="no-referrer"
                            className="w-6 h-8 rounded object-cover border border-emerald-400/50"
                          />
                        )}
                        {isOnTeam && (
                          <img
                            src={ASSETS.tokens.team}
                            alt="Miembro del equipo"
                            title="Miembro del equipo propuesto"
                            referrerPolicy="no-referrer"
                            className="w-6 h-7 object-contain"
                          />
                        )}
                        {isLeader && (
                          <img
                            src={ASSETS.tokens.leader}
                            alt="Líder actual"
                            title="Líder actual"
                            referrerPolicy="no-referrer"
                            className="w-7 h-7 object-contain rounded"
                          />
                        )}

                        {/* Vote card status during voting / reveal */}
                        {(room.phase === 'TEAM_VOTE' || room.phase === 'VOTE_SUSPENSE') &&
                          p.hasVoted && (
                            <img
                              src={ASSETS.cards.voteBack}
                              alt="Voto emitido"
                              referrerPolicy="no-referrer"
                              className="w-6 h-8 rounded object-cover border border-[#C89B3C]/50"
                            />
                          )}

                        {room.phase === 'VOTE_REVEAL' && voteReveal && (
                          <div className="flex items-center gap-1.5">
                            <span
                              className={`text-[11px] font-bold ${
                                voteReveal.vote === 'approve' ? 'text-emerald-300' : 'text-rose-300'
                              }`}
                            >
                              {voteReveal.vote === 'approve' ? 'Aprobó' : 'Rechazó'}
                            </span>
                            <img
                              src={
                                voteReveal.vote === 'approve'
                                  ? ASSETS.cards.voteApprove
                                  : ASSETS.cards.voteReject
                              }
                              alt={voteReveal.vote === 'approve' ? 'Aprobado' : 'Rechazado'}
                              referrerPolicy="no-referrer"
                              className="w-7 h-9 rounded object-cover shadow-md"
                            />
                          </div>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Vote Reveal Result Callout */}
              {room.phase === 'VOTE_REVEAL' && (
                <div
                  className={`mt-3 p-3 rounded-xl border text-center ${
                    room.voteApproved
                      ? 'border-sky-400/50 bg-sky-950/60 text-sky-100'
                      : 'border-rose-400/50 bg-rose-950/60 text-rose-100'
                  }`}
                >
                  <div className="font-display text-base font-bold">
                    {room.voteApproved ? 'Equipo Aprobado' : 'Equipo Rechazado'}
                  </div>
                  <div className="text-xs opacity-90 mt-0.5 tabular-nums">
                    {room.voteReveals.filter((v) => v.vote === 'approve').length} a favor ·{' '}
                    {room.voteReveals.filter((v) => v.vote === 'reject').length} en contra ·
                    Avanzando en {voteCountdown}s
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      send({ type: 'room:skip_vote_reveal', roomCode: room.roomCode })
                    }
                    className="mt-2 px-3 py-1 rounded-lg bg-white/15 hover:bg-white/25 text-xs font-semibold cursor-pointer"
                  >
                    Continuar ahora
                  </button>
                </div>
              )}
            </aside>

            {/* Right Main Stage: Status Header + Board or Quest Reveal */}
            <section className="lg:col-span-8 flex flex-col gap-3 min-h-0">
              {/* Phase Callout Header */}
              <div className="shrink-0 rounded-2xl border border-[#C89B3C]/30 bg-[#121824]/95 px-5 py-3 flex items-center justify-between gap-4">
                <div>
                  <h1 className="font-display text-lg lg:text-xl font-bold text-[#F5E6C4]">
                    {headline.title}
                  </h1>
                  <p className="text-xs lg:text-sm text-slate-300 mt-0.5">{headline.subtitle}</p>
                </div>

                {activeQuest && room.phase !== 'QUEST_REVEAL' && (
                  <div className="text-right shrink-0">
                    <div className="text-xs font-semibold text-[#C89B3C]">
                      Gesta {activeQuest.questNumber} · {activeQuest.requiredPlayers} jugadores
                    </div>
                    <div className="text-[11px] text-slate-400">
                      Falla con {activeQuest.failsRequired}{' '}
                      {activeQuest.failsRequired === 1 ? 'fracaso' : 'fracasos'}
                    </div>
                  </div>
                )}
              </div>

              {(room.phase === 'TEAM_SELECTION' || room.phase === 'TEAM_VOTE') &&
                room.consecutiveRejections === 4 && (
                  <div className="shrink-0 rounded-xl border border-rose-500/50 bg-rose-950/70 px-4 py-2 flex items-center justify-center gap-2 text-xs font-semibold text-rose-100">
                    <AlertTriangle className="w-4 h-4 text-rose-300 shrink-0" />
                    <span>
                      ¡Peligro! Ya hubo 4 rechazos seguidos: si se rechaza este equipo, los Esbirros
                      ganan automáticamente.
                    </span>
                  </div>
                )}

              {/* Center Stage: either QUEST_REVEAL full stage or BoardCanvas */}
              {room.phase === 'QUEST_REVEAL' ? (
                <div className="flex-1 min-h-0 rounded-2xl border border-white/15 bg-black/35 backdrop-blur-sm p-6 flex flex-col items-center justify-center gap-6">
                  <div className="text-center">
                    <div className="text-xs font-semibold tracking-widest uppercase text-[#C89B3C]">
                      Resultado de la Gesta {room.activeQuestNumber ?? ''}
                    </div>
                    <h2 className="font-display text-3xl lg:text-4xl font-bold text-white mt-1">
                      {room.questOutcome === 'success'
                        ? '¡LA GESTA FUE EXITOSA!'
                        : room.questOutcome === 'fail'
                          ? '¡LA GESTA HA FRACASADO!'
                          : 'Revelando Cartas de Misión…'}
                    </h2>
                  </div>

                  {/* Cards row: face-down until stepped */}
                  <div className="flex flex-wrap items-center justify-center gap-5">
                    {Array.from({
                      length: Math.max(
                        room.proposedTeamIds.length,
                        room.questRevealedCards.length,
                      ),
                    }).map((_, idx) => {
                      const revealedCard = room.questRevealedCards[idx];
                      const isFlipped = !!revealedCard;
                      return (
                        <div
                          key={idx}
                          className="perspective-1000 w-32 sm:w-36 lg:w-44 aspect-[2/3]"
                        >
                          <div
                            className={`relative w-full h-full preserve-3d transition-transform duration-700 ${
                              isFlipped ? 'rotate-y-180' : ''
                            }`}
                          >
                            {/* Back */}
                            <div className="absolute inset-0 backface-hidden rounded-xl overflow-hidden border-2 border-[#C89B3C]/50 shadow-2xl">
                              <img
                                src={ASSETS.cards.missionBack}
                                alt="Carta de misión oculta"
                                referrerPolicy="no-referrer"
                                className="w-full h-full object-cover"
                              />
                            </div>
                            {/* Front */}
                            <div className="absolute inset-0 backface-hidden rotate-y-180 rounded-xl overflow-hidden border-2 border-white/40 shadow-2xl">
                              {revealedCard && (
                                <img
                                  src={
                                    revealedCard === 'success'
                                      ? ASSETS.cards.missionSuccess
                                      : ASSETS.cards.missionFail
                                  }
                                  alt={revealedCard === 'success' ? 'Éxito' : 'Fracaso'}
                                  referrerPolicy="no-referrer"
                                  className="w-full h-full object-cover"
                                />
                              )}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>

                  {room.questOutcome && (
                    <p className="text-sm text-slate-200">
                      Actualizando el tablero y preparando el siguiente paso…
                    </p>
                  )}
                </div>
              ) : (
                <div className="flex-1 min-h-0 flex flex-col gap-3">
                  <div className="flex-1 min-h-0">
                    <BoardCanvas room={room} />
                  </div>

                  {room.phase === 'QUEST_EXECUTION' && (
                    <div className="shrink-0 rounded-xl border border-white/10 bg-[#121824]/90 px-4 py-2.5 flex items-center justify-center gap-4">
                      <span className="text-xs text-slate-300">Cartas de misión recibidas:</span>
                      <div className="flex items-center gap-2">
                        {room.proposedTeamIds.map((tid) => {
                          const member = room.players.find((p) => p.id === tid);
                          return (
                            <div
                              key={tid}
                              className={`flex items-center gap-1.5 px-2.5 py-1 rounded-lg border text-xs ${
                                member?.hasSubmittedQuest
                                  ? 'border-emerald-500/40 bg-emerald-950/40 text-emerald-200'
                                  : 'border-white/10 bg-white/5 text-slate-400'
                              }`}
                            >
                              <span>{member?.name}</span>
                              <span>{member?.hasSubmittedQuest ? '✓' : '…'}</span>
                            </div>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </section>
          </div>
        )}

        {/* 5. GAME OVER */}
        {room.phase === 'GAME_OVER' && (
          <div
            className={`flex-1 min-h-0 rounded-2xl border p-5 lg:p-6 flex flex-col justify-between max-w-7xl w-full mx-auto shadow-2xl ${
              room.winner === 'ARTHUR'
                ? 'border-sky-400/40 bg-gradient-to-br from-[#0B1E3D] via-[#10284F] to-[#0B111E]'
                : 'border-rose-500/40 bg-gradient-to-br from-[#3D0B14] via-[#54111D] to-[#13080B]'
            }`}
          >
            {/* Header Winner Banner */}
            <div className="flex flex-col sm:flex-row items-center justify-between gap-4 border-b border-white/15 pb-4">
              <div className="flex items-center gap-4">
                <img
                  src={
                    room.winner === 'ARTHUR'
                      ? ASSETS.cards.loyaltyArthur
                      : ASSETS.cards.loyaltyMordred
                  }
                  alt={room.winner === 'ARTHUR' ? 'Paladines de Arturo' : 'Esbirros de Mordred'}
                  referrerPolicy="no-referrer"
                  className="w-16 h-22 rounded-xl object-cover border-2 border-[#C89B3C]/60 shadow-xl"
                />
                <div>
                  <div className="text-xs font-semibold uppercase tracking-widest text-[#F5E6C4]/80">
                    Fin de la Partida
                  </div>
                  <h1 className="font-display text-2xl lg:text-3xl font-bold text-white">
                    {room.winner === 'ARTHUR'
                      ? '¡Victoria para los Paladines de Arturo!'
                      : '¡Victoria para los Esbirros de Mordred!'}
                  </h1>
                  <p className="text-sm text-slate-200 mt-0.5">
                    {room.winReason === 'GOOD_MISSIONS' &&
                      'El Bien completó 3 gestas exitosas y Merlín sobrevivió al tiro del Asesino.'}
                    {room.winReason === 'EVIL_MISSIONS' &&
                      'Las fuerzas del Mal lograron sabotear 3 gestas.'}
                    {room.winReason === 'EVIL_FIVE_REJECTIONS' &&
                      'El consejo rechazó 5 equipos consecutivos y el caos consumió Ávalon.'}
                    {room.winReason === 'EVIL_ASSASSINATION' &&
                      'El Bien completó 3 gestas, pero el Asesino descubrió y eliminó a Merlín.'}
                  </p>
                </div>
              </div>

              <img
                src={ASSETS.logo}
                alt="AVALON"
                referrerPolicy="no-referrer"
                className="h-12 w-auto object-contain hidden md:block"
              />
            </div>

            {/* Winners (larger, top) & Losers (smaller, bottom) */}
            <div className="flex-1 min-h-0 flex flex-col justify-center gap-4 py-3 overflow-y-auto thin-scroll">
              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-[#F5E6C4] mb-2">
                  Equipo Ganador
                </div>
                <div className="flex flex-wrap justify-center gap-3">
                  {room.players
                    .filter((p) => p.loyalty === room.winner)
                    .map((p) => (
                      <div
                        key={p.id}
                        className="flex flex-col items-center p-2 rounded-xl bg-black/35 border border-[#C89B3C]/50 shadow-xl"
                      >
                        <img
                          src={p.roleCard}
                          alt={p.roleLabel}
                          referrerPolicy="no-referrer"
                          className="w-24 lg:w-28 aspect-[2/3] rounded-lg object-cover"
                        />
                        <div className="mt-1.5 text-sm font-bold text-white">{p.name}</div>
                        <div className="text-[11px] text-[#F5E6C4]">{p.roleLabel}</div>
                      </div>
                    ))}
                </div>
              </div>

              <div>
                <div className="text-xs font-semibold uppercase tracking-wider text-slate-300 mb-2">
                  Equipo Perdedor
                </div>
                <div className="flex flex-wrap justify-center gap-2.5">
                  {room.players
                    .filter((p) => p.loyalty !== room.winner)
                    .map((p) => (
                      <div
                        key={p.id}
                        className={`flex flex-col items-center p-1.5 rounded-xl bg-black/30 border ${
                          room.assassinatedPlayerId === p.id
                            ? 'border-rose-400/80'
                            : 'border-white/15'
                        }`}
                      >
                        <img
                          src={p.roleCard}
                          alt={p.roleLabel}
                          referrerPolicy="no-referrer"
                          className="w-16 lg:w-20 aspect-[2/3] rounded-lg object-cover opacity-90"
                        />
                        <div className="mt-1 text-xs font-semibold text-slate-200">{p.name}</div>
                        <div className="text-[10px] text-slate-400">
                          {p.roleLabel}
                          {room.assassinatedPlayerId === p.id ? ' · Ejecutado' : ''}
                        </div>
                      </div>
                    ))}
                </div>
              </div>
            </div>

            {/* 3 End Screen Buttons */}
            <div className="pt-3 border-t border-white/15 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => send({ type: 'room:rematch', roomCode: room.roomCode })}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-[#C89B3C] hover:bg-[#D9AC4C] text-[#0B0F17] font-display font-bold text-sm cursor-pointer shadow-lg"
              >
                <RotateCcw className="w-4 h-4" />
                <span>Revancha</span>
              </button>

              <button
                type="button"
                onClick={() => send({ type: 'room:new_game', roomCode: room.roomCode })}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-white/15 hover:bg-white/25 text-white font-display font-bold text-sm cursor-pointer border border-white/20"
              >
                <Users className="w-4 h-4" />
                <span>Nuevo juego</span>
              </button>

              <button
                type="button"
                onClick={handleCloseGame}
                className="inline-flex items-center gap-2 px-6 py-3 rounded-xl bg-rose-950/70 hover:bg-rose-900/80 text-rose-100 font-display font-bold text-sm cursor-pointer border border-rose-500/40"
              >
                <Power className="w-4 h-4" />
                <span>Salir del juego</span>
              </button>
            </div>
          </div>
        )}
      </main>

      {/* Confirm Close Modal */}
      {confirmClose && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
          <div className="w-full max-w-sm rounded-2xl border border-rose-500/35 bg-[#121824] p-6 shadow-2xl">
            <h3 className="font-display text-lg font-bold text-[#F5E6C4]">
              ¿Cerrar esta partida?
            </h3>
            <p className="mt-2 text-sm text-slate-300">
              Se desconectará a todos los jugadores y la Smart TV volverá a la pantalla de inicio.
            </p>
            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setConfirmClose(false)}
                className="px-4 py-2 rounded-xl border border-white/15 text-sm font-medium text-slate-300 hover:bg-white/10 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={handleCloseGame}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-sm font-semibold cursor-pointer"
              >
                Cerrar partida
              </button>
            </div>
          </div>
        </div>
      )}

      <RulesModal open={showRules} onClose={() => setShowRules(false)} />
    </div>
  );
};
