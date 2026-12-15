import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Crown,
  Eye,
  Lock,
  LogOut,
  RotateCcw,
  Shield,
  Skull,
  Sparkles,
  Users,
} from 'lucide-react';
import { ASSETS } from '../../shared/avalon';
import type {
  Loyalty,
  PrivatePlayerKnowledge,
  PublicRoomState,
} from '../../shared/avalon';
import type { WsStatus } from '../../hooks/useAvalonSocket';
import { useWakeLock } from '../../hooks/useWakeLock';
import { ConnectionBadge } from '../ConnectionBadge';
import { GameConfigPanel } from '../GameConfigPanel';
import { PWAInstallButton } from '../PWAInstallButton';
import { RulesModal } from '../RulesModal';

interface PlayerViewProps {
  room: PublicRoomState;
  playerId: string;
  privateKnowledge: PrivatePlayerKnowledge | null;
  ladyResult: { targetName: string; loyalty: Loyalty } | null;
  wsStatus: WsStatus;
  errorMsg: string | null;
  onClearError: () => void;
  onClearLadyResult: () => void;
  onLeaveLocal: () => void;
  send: (payload: Record<string, unknown>) => boolean;
}

export const PlayerView: React.FC<PlayerViewProps> = ({
  room,
  playerId,
  privateKnowledge,
  ladyResult,
  wsStatus,
  errorMsg,
  onClearError,
  onClearLadyResult,
  onLeaveLocal,
  send,
}) => {
  // Keep phone screen awake while actively in a room
  useWakeLock(true);

  const [showRules, setShowRules] = useState(false);
  const [peekingRole, setPeekingRole] = useState(false);
  const [hasPeekedRole, setHasPeekedRole] = useState(false);
  const [peekingLady, setPeekingLady] = useState(false);
  const [hasPeekedLady, setHasPeekedLady] = useState(false);
  const [selectedTeamIds, setSelectedTeamIds] = useState<string[]>([]);
  const [warnGoodFailOpen, setWarnGoodFailOpen] = useState(false);
  const [assassinConfirmTarget, setAssassinConfirmTarget] = useState<{
    id: string;
    name: string;
  } | null>(null);
  const [stayConfirmed, setStayConfirmed] = useState(false);
  const [localSelectedVote, setLocalSelectedVote] = useState<'approve' | 'reject' | null>(null);

  const me = room.players.find((p) => p.id === playerId);
  const myIndex = room.players.findIndex((p) => p.id === playerId);
  const isLeader = myIndex !== -1 && myIndex === room.leaderIndex;
  const isHost = !!me?.isHost;

  const effectiveQuestNum = room.activeQuestNumber;
  const effectiveQuest = room.quests.find((q) => q.questNumber === effectiveQuestNum);
  const successesCount = room.quests.filter((q) => q.status === 'success').length;
  const myVote = me?.hasVoted;

  // Release hold-to-peek overlays reliably if pointer is released anywhere on screen
  useEffect(() => {
    if (!peekingRole && !peekingLady) return;
    const stopPeeking = () => {
      setPeekingRole(false);
      setPeekingLady(false);
    };
    window.addEventListener('pointerup', stopPeeking);
    window.addEventListener('pointercancel', stopPeeking);
    window.addEventListener('blur', stopPeeking);
    return () => {
      window.removeEventListener('pointerup', stopPeeking);
      window.removeEventListener('pointercancel', stopPeeking);
      window.removeEventListener('blur', stopPeeking);
    };
  }, [peekingRole, peekingLady]);

  // Reset per-round / per-phase local states cleanly
  useEffect(() => {
    if (room.phase === 'LOBBY' || room.phase === 'CONFIGURING') {
      setHasPeekedRole(false);
      setPeekingRole(false);
      setStayConfirmed(false);
    }
    if (room.phase !== 'TEAM_VOTE') {
      setLocalSelectedVote(null);
    }
    if (room.phase !== 'TEAM_SELECTION') {
      setSelectedTeamIds([]);
    }
    if (room.phase !== 'LADY_OF_LAKE') {
      setPeekingLady(false);
      setHasPeekedLady(false);
    }
  }, [room.phase]);

  useEffect(() => {
    setSelectedTeamIds([]);
  }, [room.leaderIndex, room.activeQuestNumber]);

  useEffect(() => {
    setHasPeekedLady(false);
    setPeekingLady(false);
  }, [room.ladyOfLake?.targetId, room.ladyOfLake?.usesCount]);

  const handleToggleTeamMember = (id: string) => {
    const maxMembers = effectiveQuest?.requiredPlayers ?? 0;
    if (!maxMembers) return;
    setSelectedTeamIds((prev) => {
      if (prev.includes(id)) return prev.filter((item) => item !== id);
      if (prev.length >= maxMembers) return prev;
      return [...prev, id];
    });
  };

  const handleSelectQuest = (questNumber: number) => {
    send({
      type: 'leader:select_quest',
      roomCode: room.roomCode,
      questNumber,
    });
  };

  const handleSubmitTeam = () => {
    if (!effectiveQuest) return;
    send({
      type: 'leader:propose_team',
      roomCode: room.roomCode,
      questNumber: room.settings.questTargeting ? effectiveQuest.questNumber : null,
      teamIds: selectedTeamIds,
    });
    setSelectedTeamIds([]);
  };

  const handleVote = (vote: 'approve' | 'reject') => {
    setLocalSelectedVote(vote);
    send({ type: 'player:cast_vote', roomCode: room.roomCode, vote });
  };

  const handleAttemptQuestCard = (card: 'success' | 'fail') => {
    if (card === 'fail' && privateKnowledge?.loyalty === 'ARTHUR') {
      setWarnGoodFailOpen(true);
      return;
    }
    send({ type: 'player:submit_quest', roomCode: room.roomCode, card });
  };

  const handleLeaveRoom = () => {
    send({ type: 'player:leave', roomCode: room.roomCode });
    onLeaveLocal();
  };

  const renderKnowledgeDetails = (knowledge: PrivatePlayerKnowledge) => (
    <div className="space-y-2.5 text-left">
      <div className="flex items-center justify-between gap-2">
        <div>
          <div className="text-xs text-slate-400">Tu Identidad Secreta</div>
          <div className="font-display text-lg font-bold text-[#F5E6C4]">
            {knowledge.roleLabel}
          </div>
        </div>
        <span
          className={`text-xs font-semibold px-2.5 py-1 rounded-lg border ${
            knowledge.loyalty === 'ARTHUR'
              ? 'border-sky-400/40 bg-sky-950/60 text-sky-200'
              : 'border-rose-400/40 bg-rose-950/60 text-rose-200'
          }`}
        >
          {knowledge.loyaltyLabel}
        </span>
      </div>

      <p className="text-xs text-slate-300 leading-relaxed">{knowledge.roleDescription}</p>

      {knowledge.knownEvilNames.length > 0 && (
        <div className="rounded-xl border border-rose-500/35 bg-rose-950/40 p-3">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-rose-300 mb-1">
            {knowledge.role === 'merlin'
              ? 'Esbirros del Mal que conoces'
              : 'Tus aliados del Mal'}
          </div>
          <div className="text-sm font-bold text-white">
            {knowledge.knownEvilNames.join(', ')}
          </div>
        </div>
      )}

      {knowledge.merlinCandidates.length > 0 && (
        <div className="rounded-xl border border-sky-500/35 bg-sky-950/40 p-3">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-sky-300 mb-1">
            Visión de Percival
          </div>
          <div className="text-sm font-bold text-white">
            {knowledge.merlinCandidates.join(' · ')}
          </div>
        </div>
      )}

      {knowledge.notes.length > 0 && (
        <div className="text-xs text-amber-200 bg-amber-950/40 border border-amber-500/30 rounded-lg p-2.5">
          {knowledge.notes.map((n, i) => (
            <p key={i}>{n}</p>
          ))}
        </div>
      )}

      {/* Strategic recommendation for standard Paladin or Oberon (and helpful for everyone) */}
      {(knowledge.role === 'paladin' || knowledge.role === 'oberon') && (
        <div className="rounded-xl border border-[#C89B3C]/30 bg-[#171F30] p-3">
          <div className="text-[11px] font-semibold uppercase tracking-wider text-[#C89B3C] mb-1">
            Consejo Estratégico
          </div>
          <p className="text-xs text-slate-200 leading-relaxed">{knowledge.strategicTip}</p>
        </div>
      )}
    </div>
  );

  return (
    <div className="h-[100dvh] w-screen overflow-hidden flex flex-col bg-[#0B0F17] text-[#F1ECE1]">
      {/* Compact Mobile Header (<= 12% height) */}
      <header className="h-14 shrink-0 px-3.5 border-b border-white/10 bg-[#101622]/95 flex items-center justify-between gap-2 z-20">
        <div className="flex items-center gap-2 min-w-0">
          <span className="font-mono-tabular text-xs font-bold text-[#C89B3C] px-2 py-0.5 rounded bg-[#C89B3C]/15 border border-[#C89B3C]/30 shrink-0">
            {room.roomCode}
          </span>
          <div className="min-w-0">
            <div className="text-sm font-semibold text-[#F5E6C4] truncate">
              {me?.name ?? 'Jugador'}
            </div>
            <div className="text-[11px] text-slate-400 tabular-nums">
              Turno #{me?.turnOrder ?? '-'}
              {isLeader && room.phase !== 'LOBBY' && room.phase !== 'CONFIGURING'
                ? ' · Líder'
                : ''}
            </div>
          </div>
        </div>

        <div className="flex items-center gap-1.5 shrink-0">
          <ConnectionBadge status={wsStatus} compact />

          {privateKnowledge && room.phase !== 'ROLE_REVEAL' && room.phase !== 'GAME_OVER' && (
            <button
              type="button"
              onPointerDown={() => setPeekingRole(true)}
              onContextMenu={(e) => e.preventDefault()}
              className="inline-flex items-center gap-1 px-2.5 py-2 rounded-lg border border-[#C89B3C]/40 bg-[#C89B3C]/15 text-xs font-semibold text-[#F5E6C4] select-none touch-none touch-no-callout cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5 text-[#C89B3C]" />
              <span>Mi Rol</span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setShowRules(true)}
            className="p-2 rounded-lg border border-white/10 bg-white/5 text-slate-300 cursor-pointer"
            aria-label="Reglamento"
          >
            <BookOpen className="w-4 h-4" />
          </button>

          <PWAInstallButton compact />
        </div>
      </header>

      {/* Error Toast */}
      {errorMsg && (
        <div className="mx-3 mt-2 px-3 py-2 rounded-xl border border-rose-500/40 bg-rose-950/75 text-rose-100 text-xs flex items-center justify-between gap-2 shrink-0">
          <span>{errorMsg}</span>
          <button
            type="button"
            onClick={onClearError}
            className="font-bold text-rose-200 px-1.5 cursor-pointer"
          >
            ✕
          </button>
        </div>
      )}

      {/* Main Content */}
      <main className="flex-1 min-h-0 p-4 flex flex-col overflow-y-auto thin-scroll">
        {/* 1. LOBBY */}
        {room.phase === 'LOBBY' && (
          <div className="flex-1 flex flex-col justify-between gap-4 max-w-md w-full mx-auto">
            {room.rematchPromptActive && !stayConfirmed ? (
              <div className="rounded-2xl border border-[#C89B3C]/45 bg-[#151D2E] p-5 text-center space-y-4 my-auto">
                <Sparkles className="w-8 h-8 text-[#C89B3C] mx-auto" />
                <h2 className="font-display text-xl font-bold text-[#F5E6C4]">
                  Nuevo Juego en Sala {room.roomCode}
                </h2>
                <p className="text-sm text-slate-300">
                  La Smart TV inició un nuevo juego permitiendo más jugadores. ¿Deseas mantenerte
                  conectado para la siguiente partida?
                </p>
                <div className="grid grid-cols-1 gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setStayConfirmed(true)}
                    className="w-full py-3 rounded-xl bg-[#C89B3C] text-[#0B0F17] font-display font-bold text-sm cursor-pointer"
                  >
                    Mantenerme conectado
                  </button>
                  <button
                    type="button"
                    onClick={handleLeaveRoom}
                    className="w-full py-3 rounded-xl border border-rose-500/40 bg-rose-950/40 text-rose-200 font-semibold text-sm cursor-pointer"
                  >
                    Desconectarme
                  </button>
                </div>
              </div>
            ) : (
              <>
                <div className="rounded-2xl border border-white/10 bg-[#121824] p-4">
                  <div className="flex items-center justify-between mb-3">
                    <div className="flex items-center gap-2">
                      <Users className="w-4 h-4 text-[#C89B3C]" />
                      <span className="font-display text-sm font-bold text-[#F5E6C4]">
                        Sala de Espera
                      </span>
                    </div>
                    <span className="font-mono-tabular text-xs text-slate-300">
                      {room.players.length} / 10 jugadores
                    </span>
                  </div>

                  <div className="space-y-1.5 max-h-[42dvh] overflow-y-auto thin-scroll">
                    {room.players.map((p, idx) => (
                      <div
                        key={p.id}
                        className={`flex items-center justify-between px-3 py-2 rounded-xl border text-sm ${
                          p.id === playerId
                            ? 'border-[#C89B3C]/50 bg-[#C89B3C]/12 text-[#F5E6C4]'
                            : 'border-white/10 bg-[#171F30] text-slate-200'
                        }`}
                      >
                        <span className="truncate">
                          <span className="font-mono-tabular text-xs text-[#C89B3C] mr-2">
                            {idx + 1}.
                          </span>
                          {p.name}
                        </span>
                        {p.isHost && (
                          <span className="text-[11px] text-amber-300 font-medium">Anfitrión</span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                <div className="space-y-2.5">
                  {isHost ? (
                    <button
                      type="button"
                      disabled={room.players.length < 5 || room.players.length > 10}
                      onClick={() =>
                        send({ type: 'room:enter_config', roomCode: room.roomCode })
                      }
                      className="w-full py-3.5 rounded-xl bg-[#C89B3C] disabled:bg-slate-700 disabled:text-slate-400 text-[#0B0F17] font-display font-bold text-sm cursor-pointer disabled:cursor-not-allowed"
                    >
                      {room.players.length < 5
                        ? `Esperando jugadores (${room.players.length}/5 mínimo)`
                        : 'Configurar Partida'}
                    </button>
                  ) : (
                    <div className="rounded-xl border border-white/10 bg-[#121824] p-3.5 text-center text-xs text-slate-300">
                      Mira la Smart TV. Esperando a que se complete la mesa y comience la partida…
                    </div>
                  )}

                  <button
                    type="button"
                    onClick={handleLeaveRoom}
                    className="w-full py-2.5 rounded-xl border border-white/10 text-xs text-slate-400 hover:text-white flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>Salir de la sala</span>
                  </button>
                </div>
              </>
            )}
          </div>
        )}

        {/* 2. CONFIGURING */}
        {room.phase === 'CONFIGURING' && (
          <div className="flex-1 max-w-md w-full mx-auto">
            {isHost ? (
              <GameConfigPanel
                players={room.players}
                settings={room.settings}
                compactMobile
                onUpdateSettings={(partial) =>
                  send({
                    type: 'room:update_settings',
                    roomCode: room.roomCode,
                    settings: partial,
                  })
                }
                onStartGame={() => send({ type: 'room:start_game', roomCode: room.roomCode })}
              />
            ) : (
              <div className="h-full flex flex-col items-center justify-center text-center gap-4">
                <Crown className="w-10 h-10 text-[#C89B3C]" />
                <h2 className="font-display text-xl font-bold text-[#F5E6C4]">
                  Configurando la Partida
                </h2>
                <p className="text-sm text-slate-300 max-w-xs">
                  El orden de turnos ya fue sorteado. El anfitrión está eligiendo los roles y
                  reglas opcionales…
                </p>
                <div className="w-full rounded-xl border border-white/10 bg-[#121824] p-3.5 text-xs text-slate-300 space-y-1">
                  <div>
                    Roles:{' '}
                    <strong className="text-white">
                      {room.settings.useSpecialRoles ? 'Con Roles Especiales' : 'Estándar'}
                    </strong>
                  </div>
                  <div>
                    Dama del Lago:{' '}
                    <strong className="text-white">
                      {room.settings.ladyOfLake ? 'Activada' : 'No'}
                    </strong>
                  </div>
                  <div>
                    Elección de Misión:{' '}
                    <strong className="text-white">
                      {room.settings.questTargeting ? 'Libre' : 'En orden'}
                    </strong>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* 3. ROLE REVEAL */}
        {room.phase === 'ROLE_REVEAL' && privateKnowledge && (
          <div className="flex-1 flex flex-col justify-between gap-4 max-w-md w-full mx-auto">
            {!me?.roleConfirmed ? (
              <>
                <div className="flex-1 flex flex-col items-center justify-center text-center gap-4">
                  <div className="space-y-1">
                    <h2 className="font-display text-xl font-bold text-[#F5E6C4]">
                      Tu Identidad Secreta
                    </h2>
                    <p className="text-xs text-slate-300 max-w-xs mx-auto">
                      Asegúrate de que nadie vea tu pantalla. Mantén presionada la carta para
                      revelar tu rol; al soltar se protegerá automáticamente.
                    </p>
                  </div>

                  <button
                    type="button"
                    onPointerDown={() => {
                      setPeekingRole(true);
                      setHasPeekedRole(true);
                    }}
                    onContextMenu={(e) => e.preventDefault()}
                    className="group relative w-44 aspect-[2/3] rounded-2xl overflow-hidden border-2 border-[#C89B3C]/65 shadow-[0_18px_45px_rgba(0,0,0,0.85)] active:scale-[0.98] transition-transform select-none touch-none touch-no-callout cursor-pointer"
                  >
                    <img
                      src={ASSETS.cards.roleBack}
                      alt="Carta protegida — mantén presionado para ver tu rol"
                      draggable={false}
                      referrerPolicy="no-referrer"
                      className="w-full h-full object-cover pointer-events-none"
                    />
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/65 to-transparent p-3 text-center">
                      <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#F5E6C4]">
                        <Eye className="w-4 h-4 text-[#C89B3C]" />
                        <span>Mantén presionado</span>
                      </div>
                    </div>
                  </button>

                  {hasPeekedRole ? (
                    <div className="inline-flex items-center gap-1.5 text-xs text-emerald-300 font-medium">
                      <CheckCircle2 className="w-4 h-4" />
                      <span>Carta revisada. Puedes mantenerla presionada de nuevo o confirmar.</span>
                    </div>
                  ) : (
                    <div className="inline-flex items-center gap-1.5 text-xs text-amber-300 font-medium">
                      <Lock className="w-3.5 h-3.5" />
                      <span>Debes ver tu carta antes de confirmar</span>
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  disabled={!hasPeekedRole}
                  onClick={() =>
                    send({ type: 'player:confirm_role', roomCode: room.roomCode })
                  }
                  className="w-full py-3.5 rounded-xl bg-[#C89B3C] hover:bg-[#D9AC4C] disabled:bg-slate-700 disabled:text-slate-400 text-[#0B0F17] font-display font-bold text-sm shadow-lg cursor-pointer disabled:cursor-not-allowed shrink-0 transition-colors"
                >
                  {hasPeekedRole ? 'Listo, enterado' : 'Mantén presionada tu carta primero'}
                </button>
              </>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center text-center gap-4">
                <div className="w-40 aspect-[2/3] rounded-2xl overflow-hidden border-2 border-[#C89B3C]/40 shadow-2xl">
                  <img
                    src={ASSETS.cards.roleBack}
                    alt="Carta oculta"
                    draggable={false}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-cover"
                  />
                </div>
                <div>
                  <h2 className="font-display text-lg font-bold text-[#F5E6C4]">
                    Identidad Protegida
                  </h2>
                  <p className="text-xs text-slate-300 mt-1">
                    Esperando a que los demás jugadores confirmen sus roles (
                    {room.players.filter((p) => p.roleConfirmed).length}/{room.players.length}).
                  </p>
                </div>
                <button
                  type="button"
                  onPointerDown={() => setPeekingRole(true)}
                  onContextMenu={(e) => e.preventDefault()}
                  className="px-4 py-2.5 rounded-xl border border-[#C89B3C]/40 bg-[#C89B3C]/15 text-xs font-semibold text-[#F5E6C4] select-none touch-none touch-no-callout cursor-pointer"
                >
                  Mantén presionado para volver a ver tu rol
                </button>
              </div>
            )}
          </div>
        )}

        {/* 4. TEAM SELECTION */}
        {room.phase === 'TEAM_SELECTION' && (
          <div className="flex-1 flex flex-col justify-between gap-3 max-w-md w-full mx-auto">
            {isLeader ? (
              <>
                <div className="space-y-3">
                  <div className="rounded-xl border border-[#C89B3C]/45 bg-[#C89B3C]/12 p-3 flex items-center gap-3">
                    <img
                      src={ASSETS.tokens.leader}
                      alt="Líder"
                      referrerPolicy="no-referrer"
                      className="w-10 h-10 rounded object-contain shrink-0"
                    />
                    <div>
                      <div className="font-display text-sm font-bold text-[#F5E6C4]">
                        ¡Eres el Líder de esta Ronda!
                      </div>
                      <div className="text-xs text-slate-300">
                        {room.settings.questTargeting
                          ? 'Elige primero qué gesta intentar (se marcará en la TV) y luego forma el equipo.'
                          : `Elige ${effectiveQuest?.requiredPlayers ?? 0} jugadores para la Gesta ${effectiveQuest?.questNumber ?? ''}. Puedes incluirte.`}
                      </div>
                    </div>
                  </div>

                  {room.consecutiveRejections === 4 && (
                    <div className="rounded-xl border border-rose-500/50 bg-rose-950/60 p-2.5 text-xs text-rose-100 flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 text-rose-300 shrink-0" />
                      <span>
                        Van 4 rechazos seguidos: si rechazan este equipo, el Mal gana la partida.
                      </span>
                    </div>
                  )}

                  {room.settings.questTargeting && (
                    <div>
                      <div className="text-xs font-semibold text-slate-300 mb-1.5">
                        1. Elige la Gesta a intentar (visible al instante en la Smart TV):
                      </div>
                      <div className="space-y-1.5">
                        {room.quests.map((q) => {
                          const completed = q.status === 'success' || q.status === 'fail';
                          const lockedFifth = q.questNumber === 5 && successesCount < 2;
                          const disabled = completed || lockedFifth;
                          const active = room.activeQuestNumber === q.questNumber;
                          return (
                            <button
                              key={q.questNumber}
                              type="button"
                              disabled={disabled}
                              onClick={() => handleSelectQuest(q.questNumber)}
                              className={`w-full min-h-[46px] px-3.5 py-2 rounded-xl border flex items-center justify-between gap-2 text-left transition-colors cursor-pointer disabled:opacity-45 disabled:cursor-not-allowed ${
                                active
                                  ? 'border-[#C89B3C] bg-[#C89B3C]/20 text-[#F5E6C4]'
                                  : q.status === 'success'
                                    ? 'border-sky-500/35 bg-sky-950/30 text-sky-200'
                                    : q.status === 'fail'
                                      ? 'border-rose-500/35 bg-rose-950/30 text-rose-200'
                                      : 'border-white/15 bg-[#121824] text-slate-200 hover:border-white/30'
                              }`}
                            >
                              <div>
                                <div className="text-sm font-bold">
                                  Gesta {q.questNumber} · {q.requiredPlayers} jugadores
                                </div>
                                <div className="text-[11px] opacity-80">
                                  {q.failsRequired > 1
                                    ? 'Requiere 2 cartas de Fracaso para fallar'
                                    : 'Falla con 1 carta de Fracaso'}
                                </div>
                              </div>
                              <span
                                className={`text-xs font-semibold shrink-0 ${
                                  active
                                    ? 'text-[#C89B3C]'
                                    : q.status === 'success'
                                      ? 'text-sky-300'
                                      : q.status === 'fail'
                                        ? 'text-rose-300'
                                        : 'text-slate-400'
                                }`}
                              >
                                {q.status === 'success'
                                  ? 'Éxito ✓'
                                  : q.status === 'fail'
                                    ? 'Fracaso ✕'
                                    : lockedFifth
                                      ? 'Requiere 2 éxitos'
                                      : active
                                        ? 'Seleccionada'
                                        : 'Elegir'}
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}

                  {effectiveQuest && (
                    <div>
                      <div className="flex items-center justify-between text-xs text-slate-300 mb-1.5">
                        <span>
                          {room.settings.questTargeting ? '2. ' : ''}Elige al equipo (puedes
                          incluirte):
                        </span>
                        <span className="font-mono-tabular font-bold text-[#C89B3C]">
                          {selectedTeamIds.length} / {effectiveQuest.requiredPlayers}
                        </span>
                      </div>
                      <div className="space-y-1.5">
                        {room.players.map((p) => {
                          const picked = selectedTeamIds.includes(p.id);
                          return (
                            <button
                              key={p.id}
                              type="button"
                              onClick={() => handleToggleTeamMember(p.id)}
                              className={`w-full min-h-[46px] px-3.5 py-2 rounded-xl border flex items-center justify-between text-sm transition-colors cursor-pointer ${
                                picked
                                  ? 'border-sky-400 bg-sky-950/60 text-white font-semibold'
                                  : 'border-white/10 bg-[#121824] text-slate-200'
                              }`}
                            >
                              <span>
                                <span className="font-mono-tabular text-xs text-[#C89B3C] mr-2">
                                  {p.turnOrder}.
                                </span>
                                {p.name}
                                {p.id === playerId ? ' (Tú)' : ''}
                              </span>
                              {picked && <CheckCircle2 className="w-4 h-4 text-sky-400" />}
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  disabled={
                    !effectiveQuest ||
                    selectedTeamIds.length !== effectiveQuest.requiredPlayers
                  }
                  onClick={handleSubmitTeam}
                  className="w-full py-3.5 rounded-xl bg-[#C89B3C] disabled:bg-slate-700 disabled:text-slate-400 text-[#0B0F17] font-display font-bold text-sm cursor-pointer disabled:cursor-not-allowed shrink-0"
                >
                  Proponer Equipo a Votación
                </button>
              </>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center text-center gap-4">
                <img
                  src={ASSETS.tokens.leader}
                  alt="Líder actual"
                  referrerPolicy="no-referrer"
                  className="w-16 h-16 rounded-xl object-contain"
                />
                <h2 className="font-display text-xl font-bold text-[#F5E6C4]">
                  {room.players[room.leaderIndex]?.name} está formando el equipo
                </h2>
                <div className="text-xs text-[#C89B3C] font-medium tabular-nums">
                  {effectiveQuest
                    ? `Gesta ${effectiveQuest.questNumber} · ${effectiveQuest.requiredPlayers} jugadores · Rechazos: ${room.consecutiveRejections}/5`
                    : `El Líder está eligiendo qué gesta intentar · Rechazos: ${room.consecutiveRejections}/5`}
                </div>
                <p className="text-sm text-slate-300 max-w-xs">
                  Participa en la discusión presencial. En cuanto envíe su propuesta recibirás tus
                  cartas de votación.
                </p>
              </div>
            )}
          </div>
        )}

        {/* 5. TEAM VOTE */}
        {room.phase === 'TEAM_VOTE' && (
          <div className="flex-1 flex flex-col justify-between gap-4 max-w-md w-full mx-auto">
            <div className="space-y-2.5">
              <div className="rounded-xl border border-white/10 bg-[#121824] p-4">
                <div className="text-xs text-slate-400">
                  Equipo propuesto por{' '}
                  <strong className="text-[#F5E6C4]">
                    {room.players[room.leaderIndex]?.name}
                  </strong>{' '}
                  (Gesta {room.activeQuestNumber})
                </div>
                <div className="mt-2.5 flex flex-wrap gap-2">
                  {room.proposedTeamIds.map((tid) => {
                    const member = room.players.find((p) => p.id === tid);
                    return (
                      <span
                        key={tid}
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-sky-400/40 bg-sky-950/50 text-xs font-semibold text-white"
                      >
                        <Shield className="w-3.5 h-3.5 text-sky-400" />
                        {member?.name}
                      </span>
                    );
                  })}
                </div>
              </div>

              {room.consecutiveRejections === 4 && (
                <div className="rounded-xl border border-rose-500/50 bg-rose-950/60 p-2.5 text-xs text-rose-100 flex items-center gap-2">
                  <AlertTriangle className="w-4 h-4 text-rose-300 shrink-0" />
                  <span>
                    ¡Último intento! Si este equipo es rechazado, los Esbirros ganan de inmediato.
                  </span>
                </div>
              )}
            </div>

            <div className="flex-1 flex flex-col justify-center gap-3">
              <p className="text-center text-xs text-slate-300">
                {myVote
                  ? localSelectedVote
                    ? 'Tu voto está registrado. Puedes cambiarlo mientras no voten todos.'
                    : 'Ya votaste en esta ronda. Toca una carta si deseas cambiar tu voto.'
                  : 'Elige tu voto en secreto mientras debaten en mesa:'}
              </p>

              <div className="grid grid-cols-2 gap-4">
                <button
                  type="button"
                  onClick={() => handleVote('approve')}
                  className={`p-2 rounded-2xl border-2 transition-transform active:scale-[0.97] cursor-pointer flex flex-col items-center gap-2 ${
                    myVote && localSelectedVote === 'approve'
                      ? 'border-emerald-400 bg-emerald-950/50 shadow-[0_0_24px_rgba(16,185,129,0.3)]'
                      : 'border-white/15 bg-[#121824]'
                  }`}
                >
                  <img
                    src={ASSETS.cards.voteApprove}
                    alt="Aprobar"
                    referrerPolicy="no-referrer"
                    className="w-full aspect-[3/4] rounded-xl object-cover"
                  />
                  <span className="font-display text-sm font-bold text-emerald-300 pb-1">
                    Aprobar
                  </span>
                </button>

                <button
                  type="button"
                  onClick={() => handleVote('reject')}
                  className={`p-2 rounded-2xl border-2 transition-transform active:scale-[0.97] cursor-pointer flex flex-col items-center gap-2 ${
                    myVote && localSelectedVote === 'reject'
                      ? 'border-rose-400 bg-rose-950/50 shadow-[0_0_24px_rgba(244,63,94,0.3)]'
                      : 'border-white/15 bg-[#121824]'
                  }`}
                >
                  <img
                    src={ASSETS.cards.voteReject}
                    alt="Rechazar"
                    referrerPolicy="no-referrer"
                    className="w-full aspect-[3/4] rounded-xl object-cover"
                  />
                  <span className="font-display text-sm font-bold text-rose-300 pb-1">
                    Rechazar
                  </span>
                </button>
              </div>
            </div>
          </div>
        )}

        {/* 6. VOTE SUSPENSE / REVEAL */}
        {(room.phase === 'VOTE_SUSPENSE' || room.phase === 'VOTE_REVEAL') && (
          <div className="flex-1 flex flex-col items-center justify-center text-center gap-4 max-w-md w-full mx-auto">
            {room.phase === 'VOTE_SUSPENSE' ? (
              <>
                <img
                  src={ASSETS.cards.voteBack}
                  alt="Revelando votos"
                  referrerPolicy="no-referrer"
                  className="w-32 aspect-[3/4] rounded-2xl object-cover border border-[#C89B3C]/50"
                />
                <h2 className="font-display text-xl font-bold text-[#F5E6C4]">
                  ¡Votación Cerrada!
                </h2>
                <p className="text-sm text-slate-300">Mira la Smart TV…</p>
              </>
            ) : (
              <>
                <div
                  className={`w-full rounded-2xl border p-6 ${
                    room.voteApproved
                      ? 'border-sky-400/50 bg-sky-950/60'
                      : 'border-rose-400/50 bg-rose-950/60'
                  }`}
                >
                  <h2 className="font-display text-2xl font-bold text-white">
                    {room.voteApproved ? 'Equipo Aprobado' : 'Equipo Rechazado'}
                  </h2>
                  <p className="text-sm text-slate-200 mt-1">
                    Observa los votos individuales en la Smart TV.
                  </p>
                </div>
                {isHost && (
                  <button
                    type="button"
                    onClick={() =>
                      send({ type: 'room:skip_vote_reveal', roomCode: room.roomCode })
                    }
                    className="px-5 py-2.5 rounded-xl border border-white/15 bg-white/10 text-xs font-semibold text-white cursor-pointer"
                  >
                    Continuar ahora
                  </button>
                )}
              </>
            )}
          </div>
        )}

        {/* 7. QUEST EXECUTION */}
        {room.phase === 'QUEST_EXECUTION' && (
          <div className="flex-1 flex flex-col justify-center gap-4 max-w-md w-full mx-auto">
            {room.proposedTeamIds.includes(playerId) ? (
              me?.hasSubmittedQuest ? (
                <div className="flex flex-col items-center text-center gap-4">
                  <img
                    src={ASSETS.cards.missionBack}
                    alt="Carta enviada"
                    referrerPolicy="no-referrer"
                    className="w-36 aspect-[2/3] rounded-xl object-cover border border-[#C89B3C]/50 shadow-2xl"
                  />
                  <h2 className="font-display text-lg font-bold text-[#F5E6C4]">
                    Carta de Gesta Enviada
                  </h2>
                  <p className="text-xs text-slate-300">
                    Esperando al resto del equipo para revelar las cartas en la Smart TV.
                  </p>
                </div>
              ) : (
                <div className="space-y-4">
                  <div className="text-center space-y-1">
                    <h2 className="font-display text-xl font-bold text-[#F5E6C4]">
                      Gesta {room.activeQuestNumber} — Tu Decisión
                    </h2>
                    <p className="text-xs text-slate-300">
                      Elige en secreto el resultado que aportarás. Las cartas se barajarán antes
                      de mostrarse en la TV.
                    </p>
                    {effectiveQuest && effectiveQuest.failsRequired > 1 && (
                      <p className="text-xs font-semibold text-amber-300">
                        Nota: esta gesta necesita 2 cartas de Fracaso para fallar.
                      </p>
                    )}
                  </div>

                  <div className="grid grid-cols-2 gap-4">
                    <button
                      type="button"
                      onClick={() => handleAttemptQuestCard('success')}
                      className="p-2 rounded-2xl border-2 border-sky-500/40 bg-[#121824] active:scale-[0.97] transition-transform cursor-pointer flex flex-col items-center gap-2"
                    >
                      <img
                        src={ASSETS.cards.missionSuccess}
                        alt="Éxito"
                        referrerPolicy="no-referrer"
                        className="w-full aspect-[2/3] rounded-xl object-cover"
                      />
                      <span className="font-display text-sm font-bold text-sky-300 pb-1">
                        Éxito
                      </span>
                    </button>

                    <button
                      type="button"
                      onClick={() => handleAttemptQuestCard('fail')}
                      className="p-2 rounded-2xl border-2 border-rose-500/40 bg-[#121824] active:scale-[0.97] transition-transform cursor-pointer flex flex-col items-center gap-2"
                    >
                      <img
                        src={ASSETS.cards.missionFail}
                        alt="Fracaso"
                        referrerPolicy="no-referrer"
                        className="w-full aspect-[2/3] rounded-xl object-cover"
                      />
                      <span className="font-display text-sm font-bold text-rose-300 pb-1">
                        Fracaso
                      </span>
                    </button>
                  </div>
                </div>
              )
            ) : (
              <div className="flex flex-col items-center text-center gap-4">
                <img
                  src={ASSETS.cards.missionBack}
                  alt="Misión en curso"
                  referrerPolicy="no-referrer"
                  className="w-32 aspect-[2/3] rounded-xl object-cover border border-white/15 opacity-80"
                />
                <h2 className="font-display text-lg font-bold text-[#F5E6C4]">
                  El equipo está en la Gesta {room.activeQuestNumber}
                </h2>
                <div className="text-xs text-[#C89B3C] font-medium tabular-nums">
                  {
                    room.players.filter(
                      (p) => room.proposedTeamIds.includes(p.id) && p.hasSubmittedQuest,
                    ).length
                  }
                  /{room.proposedTeamIds.length} cartas enviadas
                </div>
                <p className="text-xs text-slate-300 max-w-xs">
                  {privateKnowledge?.strategicTip ??
                    'Observa las expresiones del equipo mientras emiten sus cartas.'}
                </p>
              </div>
            )}
          </div>
        )}

        {/* 8. QUEST REVEAL */}
        {room.phase === 'QUEST_REVEAL' && (
          <div className="flex-1 flex flex-col items-center justify-center text-center gap-4 max-w-md w-full mx-auto">
            <h2 className="font-display text-2xl font-bold text-[#F5E6C4]">
              {room.questOutcome === 'success'
                ? '¡Gesta Exitosa!'
                : room.questOutcome === 'fail'
                  ? '¡Gesta Fracasada!'
                  : 'Revelando la Gesta…'}
            </h2>
            <p className="text-sm text-slate-300">
              Mira la Smart TV para ver el revelado carta por carta.
            </p>
          </div>
        )}

        {/* 9. LADY OF THE LAKE */}
        {room.phase === 'LADY_OF_LAKE' && room.ladyOfLake && (
          <div className="flex-1 flex flex-col justify-center gap-4 max-w-md w-full mx-auto">
            {room.ladyOfLake.step === 'choose_target' && (
              <>
                {room.ladyOfLake.holderId === playerId ? (
                  <div className="space-y-3">
                    <div className="flex items-center gap-3 rounded-xl border border-emerald-500/40 bg-emerald-950/40 p-3">
                      <img
                        src={ASSETS.tokens.ladyOfLake}
                        alt="Dama del Lago"
                        referrerPolicy="no-referrer"
                        className="w-10 h-14 rounded object-cover"
                      />
                      <div>
                        <div className="font-display text-sm font-bold text-[#F5E6C4]">
                          Tienes la Dama del Lago
                        </div>
                        <div className="text-xs text-slate-300">
                          Elige a un jugador para conocer su lealtad secreta (Bien o Mal).
                        </div>
                      </div>
                    </div>

                    <div className="space-y-1.5">
                      {room.players
                        .filter((p) => p.id !== playerId && !p.hasUsedLady)
                        .map((p) => (
                          <button
                            key={p.id}
                            type="button"
                            onClick={() =>
                              send({
                                type: 'lady:choose_target',
                                roomCode: room.roomCode,
                                targetId: p.id,
                              })
                            }
                            className="w-full min-h-[48px] px-4 py-2.5 rounded-xl border border-white/15 bg-[#121824] hover:border-[#C89B3C] text-left text-sm font-medium text-white flex items-center justify-between cursor-pointer"
                          >
                            <span>{p.name}</span>
                            <span className="text-xs text-[#C89B3C]">Investigar →</span>
                          </button>
                        ))}
                    </div>
                  </div>
                ) : (
                  <div className="text-center space-y-2">
                    <h2 className="font-display text-lg font-bold text-[#F5E6C4]">
                      La Dama del Lago
                    </h2>
                    <p className="text-sm text-slate-300">
                      {room.players.find((p) => p.id === room.ladyOfLake?.holderId)?.name} está
                      eligiendo a quién investigar.
                    </p>
                  </div>
                )}
              </>
            )}

            {room.ladyOfLake.step === 'holder_view_result' && (
              <>
                {room.ladyOfLake.holderId === playerId && ladyResult ? (
                  <div className="flex-1 flex flex-col justify-between gap-4 text-center">
                    <div className="flex-1 flex flex-col items-center justify-center gap-3">
                      <div className="space-y-1">
                        <h2 className="font-display text-lg font-bold text-[#F5E6C4]">
                          Lealtad de {ladyResult.targetName}
                        </h2>
                        <p className="text-xs text-slate-300 max-w-xs mx-auto">
                          Carta protegida. Mantén presionada la carta para ver en secreto si{' '}
                          {ladyResult.targetName} pertenece al Bien o al Mal.
                        </p>
                      </div>

                      <button
                        type="button"
                        onPointerDown={() => {
                          setPeekingLady(true);
                          setHasPeekedLady(true);
                        }}
                        onContextMenu={(e) => e.preventDefault()}
                        className="relative w-44 aspect-[2/3] rounded-2xl overflow-hidden border-2 border-[#C89B3C]/65 shadow-2xl active:scale-[0.98] transition-transform select-none touch-none touch-no-callout cursor-pointer"
                      >
                        <img
                          src={ASSETS.cards.roleBack}
                          alt="Carta de lealtad protegida"
                          draggable={false}
                          referrerPolicy="no-referrer"
                          className="w-full h-full object-cover pointer-events-none"
                        />
                        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/65 to-transparent p-3 text-center">
                          <div className="inline-flex items-center gap-1.5 text-xs font-bold text-[#F5E6C4]">
                            <Eye className="w-4 h-4 text-[#C89B3C]" />
                            <span>Mantén presionado</span>
                          </div>
                        </div>
                      </button>

                      <p className="text-xs text-slate-300 max-w-xs">
                        Puedes decir la verdad o mentir sobre lo que viste, pero no muestres la
                        pantalla. Al continuar, la ficha pasará a {ladyResult.targetName}.
                      </p>
                    </div>

                    <button
                      type="button"
                      disabled={!hasPeekedLady}
                      onClick={() => {
                        onClearLadyResult();
                        send({ type: 'lady:finish', roomCode: room.roomCode });
                      }}
                      className="w-full py-3.5 rounded-xl bg-[#C89B3C] hover:bg-[#D9AC4C] disabled:bg-slate-700 disabled:text-slate-400 text-[#0B0F17] font-display font-bold text-sm cursor-pointer disabled:cursor-not-allowed transition-colors"
                    >
                      {hasPeekedLady
                        ? 'Continuar Partida'
                        : 'Mantén presionada la carta primero'}
                    </button>
                  </div>
                ) : (
                  <div className="text-center space-y-2">
                    <h2 className="font-display text-lg font-bold text-[#F5E6C4]">
                      Revelación Privada
                    </h2>
                    <p className="text-sm text-slate-300">
                      {room.ladyOfLake.targetId === playerId
                        ? `${
                            room.players.find((p) => p.id === room.ladyOfLake?.holderId)?.name
                          } te investigó con la Dama del Lago y está observando tu carta de lealtad…`
                        : `${
                            room.players.find((p) => p.id === room.ladyOfLake?.holderId)?.name
                          } está observando en secreto la carta de lealtad de ${
                            room.players.find((p) => p.id === room.ladyOfLake?.targetId)?.name
                          }…`}
                    </p>
                  </div>
                )}
              </>
            )}
          </div>
        )}

        {/* 10. ASSASSINATION */}
        {room.phase === 'ASSASSINATION' && (
          <div className="flex-1 flex flex-col justify-center gap-4 max-w-md w-full mx-auto">
            {privateKnowledge?.role === 'assassin' ? (
              <div className="space-y-3">
                <div className="rounded-xl border border-rose-500/45 bg-rose-950/50 p-3.5 flex items-center gap-3">
                  <Skull className="w-7 h-7 text-rose-400 shrink-0" />
                  <div>
                    <div className="font-display text-sm font-bold text-white">
                      ¡Eres el Asesino! — Tiro Final
                    </div>
                    <div className="text-xs text-rose-200">
                      Acuerda con los tuyos y señala a quien creas que es Merlín.
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5">
                  {room.players
                    .filter((p) => p.id !== playerId)
                    .map((p) => {
                      const isKnownAlly = privateKnowledge.knownEvilNames.includes(p.name);
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => setAssassinConfirmTarget({ id: p.id, name: p.name })}
                          className={`w-full min-h-[48px] px-4 py-2.5 rounded-xl border text-left text-sm font-medium flex items-center justify-between cursor-pointer ${
                            isKnownAlly
                              ? 'border-rose-500/25 bg-rose-950/25 text-rose-200'
                              : 'border-white/15 bg-[#121824] hover:border-rose-400 text-white'
                          }`}
                        >
                          <span>
                            {p.name}
                            {isKnownAlly ? ' (Aliado del Mal)' : ''}
                          </span>
                          <span className="text-xs text-rose-400 font-semibold">Ejecutar</span>
                        </button>
                      );
                    })}
                </div>
              </div>
            ) : (
              <div className="text-center space-y-3">
                <Skull className="w-12 h-12 text-rose-400 mx-auto" />
                <h2 className="font-display text-xl font-bold text-[#F5E6C4]">
                  El Tiro del Asesino
                </h2>
                <p className="text-sm text-slate-300">
                  El Bien completó 3 gestas. Ahora el Asesino debe intentar descubrir quién es
                  Merlín…
                </p>
              </div>
            )}
          </div>
        )}

        {/* 11. GAME OVER */}
        {room.phase === 'GAME_OVER' && (
          <div className="flex-1 flex flex-col justify-between gap-4 max-w-md w-full mx-auto text-center">
            <div
              className={`rounded-2xl border p-5 space-y-3 ${
                privateKnowledge?.loyalty === room.winner
                  ? 'border-emerald-400/50 bg-emerald-950/40'
                  : 'border-rose-400/50 bg-rose-950/40'
              }`}
            >
              <div className="text-xs font-semibold uppercase tracking-wider text-[#F5E6C4]">
                {privateKnowledge?.loyalty === room.winner ? '¡Victoria!' : 'Derrota'}
              </div>
              <h2 className="font-display text-2xl font-bold text-white">
                {room.winner === 'ARTHUR'
                  ? 'Triunfo de Arturo'
                  : 'Triunfo de Mordred'}
              </h2>
              <p className="text-xs text-slate-200">
                Mira la Smart TV para ver todas las identidades reveladas.
              </p>
            </div>

            {isHost ? (
              <div className="space-y-2">
                <button
                  type="button"
                  onClick={() => send({ type: 'room:rematch', roomCode: room.roomCode })}
                  className="w-full py-3 rounded-xl bg-[#C89B3C] text-[#0B0F17] font-display font-bold text-sm flex items-center justify-center gap-2 cursor-pointer"
                >
                  <RotateCcw className="w-4 h-4" />
                  <span>Revancha (mismos jugadores)</span>
                </button>
                <button
                  type="button"
                  onClick={() => send({ type: 'room:new_game', roomCode: room.roomCode })}
                  className="w-full py-3 rounded-xl border border-white/15 bg-white/10 text-white font-semibold text-sm cursor-pointer"
                >
                  Nuevo juego (abrir QR)
                </button>
                <button
                  type="button"
                  onClick={() => {
                    send({ type: 'room:close', roomCode: room.roomCode });
                    onLeaveLocal();
                  }}
                  className="w-full py-2.5 rounded-xl border border-rose-500/35 text-rose-300 text-xs font-semibold cursor-pointer"
                >
                  Salir del juego y cerrar sala
                </button>
              </div>
            ) : (
              <p className="text-xs text-slate-400 pb-2">
                Esperando decisión en la Smart TV (Revancha / Nuevo juego / Salir)…
              </p>
            )}
          </div>
        )}
      </main>

      {/* Peek Role Modal while holding "Mi Rol" or protected Role Card */}
      {peekingRole && privateKnowledge && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/92 p-5 select-none pointer-events-none touch-no-callout">
          <div className="w-full max-w-sm rounded-2xl border border-[#C89B3C]/60 bg-[#121824] p-5 text-center space-y-3 shadow-2xl">
            <img
              src={privateKnowledge.roleCard}
              alt={privateKnowledge.roleLabel}
              draggable={false}
              referrerPolicy="no-referrer"
              className="w-32 mx-auto aspect-[2/3] rounded-xl object-cover border border-[#C89B3C]/50"
            />
            {renderKnowledgeDetails(privateKnowledge)}
            <div className="text-[11px] text-[#C89B3C] font-medium pt-1">
              Suelta el dedo para proteger tu carta de inmediato
            </div>
          </div>
        </div>
      )}

      {/* Peek Lady of the Lake Loyalty Modal while holding protected card */}
      {peekingLady && ladyResult && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/92 p-5 select-none pointer-events-none touch-no-callout">
          <div className="w-full max-w-sm rounded-2xl border border-[#C89B3C]/60 bg-[#121824] p-6 text-center space-y-4 shadow-2xl">
            <div className="text-xs font-semibold uppercase tracking-wider text-slate-400">
              Lealtad de {ladyResult.targetName}
            </div>
            <img
              src={
                ladyResult.loyalty === 'ARTHUR'
                  ? ASSETS.cards.loyaltyArthur
                  : ASSETS.cards.loyaltyMordred
              }
              alt={ladyResult.loyalty === 'ARTHUR' ? 'Paladín de Arturo' : 'Esbirro de Mordred'}
              draggable={false}
              referrerPolicy="no-referrer"
              className="w-40 mx-auto aspect-[2/3] rounded-xl object-cover border-2 border-[#C89B3C]/60 shadow-2xl"
            />
            <div
              className={`font-display text-lg font-bold ${
                ladyResult.loyalty === 'ARTHUR' ? 'text-sky-300' : 'text-rose-300'
              }`}
            >
              {ladyResult.loyalty === 'ARTHUR'
                ? 'Leal Paladín de Arturo (Bien)'
                : 'Esbirro de Mordred (Mal)'}
            </div>
            <div className="text-[11px] text-[#C89B3C] font-medium">
              Suelta el dedo para proteger la carta de inmediato
            </div>
          </div>
        </div>
      )}

      {/* Inciso 3: Non-blocking friendly warning for Good player tapping Fail */}
      {warnGoodFailOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 backdrop-blur-sm p-4">
          <div className="w-full max-w-sm rounded-2xl border border-amber-500/45 bg-[#121824] p-6 shadow-2xl">
            <div className="flex items-center gap-2.5 text-amber-300 mb-2">
              <AlertTriangle className="w-5 h-5 shrink-0" />
              <h3 className="font-display text-base font-bold">Aviso de Honor</h3>
            </div>
            <p className="text-sm text-slate-200 leading-relaxed">
              Eres un <strong>Leal Paladín de Arturo</strong>. Según el reglamento oficial, los
              caballeros del Bien deben apoyar siempre la gesta con <strong>Éxito</strong>. Puedes
              cambiar tu carta o decidir libremente continuar.
            </p>
            <div className="mt-5 flex flex-col gap-2">
              <button
                type="button"
                onClick={() => {
                  setWarnGoodFailOpen(false);
                  send({ type: 'player:submit_quest', roomCode: room.roomCode, card: 'success' });
                }}
                className="w-full py-2.5 rounded-xl bg-sky-600 hover:bg-sky-500 text-white text-sm font-semibold cursor-pointer"
              >
                Cambiar a Éxito
              </button>
              <button
                type="button"
                onClick={() => {
                  setWarnGoodFailOpen(false);
                  send({ type: 'player:submit_quest', roomCode: room.roomCode, card: 'fail' });
                }}
                className="w-full py-2.5 rounded-xl border border-rose-500/40 bg-rose-950/40 text-rose-200 text-sm font-medium cursor-pointer"
              >
                Enviar Fracaso de todos modos
              </button>
              <button
                type="button"
                onClick={() => setWarnGoodFailOpen(false)}
                className="w-full py-2 text-xs text-slate-400 cursor-pointer"
              >
                Volver
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Assassin Execution Confirmation Modal */}
      {assassinConfirmTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 backdrop-blur-sm p-4">
          <div className="w-full max-w-sm rounded-2xl border border-rose-500/50 bg-[#121824] p-6 shadow-2xl">
            <h3 className="font-display text-lg font-bold text-white">
              Confirmar Ejecución Final
            </h3>
            <p className="mt-2 text-sm text-slate-300">
              ¿Estás completamente seguro de eliminar a{' '}
              <strong className="text-rose-300">{assassinConfirmTarget.name}</strong> creyendo que
              es Merlín? Esta acción decide al ganador.
            </p>
            <div className="mt-5 flex items-center justify-end gap-2.5">
              <button
                type="button"
                onClick={() => setAssassinConfirmTarget(null)}
                className="px-4 py-2 rounded-xl border border-white/15 text-sm text-slate-300 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                onClick={() => {
                  const targetId = assassinConfirmTarget.id;
                  setAssassinConfirmTarget(null);
                  send({ type: 'assassin:execute', roomCode: room.roomCode, targetId });
                }}
                className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white text-sm font-bold cursor-pointer"
              >
                Confirmar Tiro
              </button>
            </div>
          </div>
        </div>
      )}

      <RulesModal open={showRules} onClose={() => setShowRules(false)} />
    </div>
  );
};
