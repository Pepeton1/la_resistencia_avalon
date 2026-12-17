import React, { useEffect, useState } from 'react';
import { BookOpen, Home, Monitor, RefreshCw, Smartphone, Users } from 'lucide-react';
import { ASSETS } from '../shared/avalon';
import type { WsStatus } from '../hooks/useAvalonSocket';
import { ConnectionBadge } from './ConnectionBadge';
import { PWAInstallButton } from './PWAInstallButton';
import { RulesModal } from './RulesModal';

interface ActiveRoomSummary {
  roomCode: string;
  playerCount: number;
  updatedAt: number;
}

interface HomeViewProps {
  wsStatus: WsStatus;
  initialQrRoom: string | null;
  errorMsg: string | null;
  roomClosedNotice: boolean;
  onClearError: () => void;
  onCreateTvRoom: (roomCode: string) => void;
  onJoinPlayer: (params: {
    roomCode: string;
    name: string;
    password?: string;
    viaQr?: boolean;
  }) => void;
}

export const HomeView: React.FC<HomeViewProps> = ({
  wsStatus,
  initialQrRoom,
  errorMsg,
  roomClosedNotice,
  onClearError,
  onCreateTvRoom,
  onJoinPlayer,
}) => {
  const [creating, setCreating] = useState(false);
  const [joinMode, setJoinMode] = useState<boolean>(!!initialQrRoom);
  const [roomCode, setRoomCode] = useState<string>(initialQrRoom ?? '');
  const [password, setPassword] = useState<string>('');
  const [alias, setAlias] = useState<string>('');
  const [activeRooms, setActiveRooms] = useState<ActiveRoomSummary[]>([]);
  const [loadingRooms, setLoadingRooms] = useState(false);
  const [showRules, setShowRules] = useState(false);

  const viaQr = !!initialQrRoom && roomCode.trim().toUpperCase() === initialQrRoom.toUpperCase();

  const fetchActiveRooms = async () => {
    setLoadingRooms(true);
    try {
      const res = await fetch('/api/rooms');
      if (res.ok) {
        const data = (await res.json()) as { rooms: ActiveRoomSummary[] };
        setActiveRooms(data.rooms ?? []);
      }
    } catch {
      // ignore network fetch errors
    } finally {
      setLoadingRooms(false);
    }
  };

  useEffect(() => {
    if (joinMode && !viaQr) {
      fetchActiveRooms();
    }
  }, [joinMode, viaQr]);

  const handleCreateGame = async () => {
    setCreating(true);
    onClearError();
    try {
      const res = await fetch('/api/rooms', { method: 'POST' });
      if (res.ok) {
        const data = (await res.json()) as { roomCode: string };
        onCreateTvRoom(data.roomCode);
      }
    } finally {
      setCreating(false);
    }
  };

  const handleJoinSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!roomCode.trim() || !alias.trim()) return;
    onJoinPlayer({
      roomCode: roomCode.trim().toUpperCase(),
      name: alias.trim(),
      password: password.trim(),
      viaQr,
    });
  };

  return (
    <div className="h-[100dvh] w-screen overflow-hidden flex flex-col bg-[radial-gradient(ellipse_at_top,_#172338_0%,_#0B0F17_70%)] text-[#F1ECE1]">
      {/* Subtle Top Bar */}
      <header className="h-14 shrink-0 px-3 sm:px-5 flex items-center justify-between gap-2 border-b border-white/10">
        <div className="flex items-center shrink-0">
          <a
            href="https://pepeton1.github.io/ficha_tablero/"
            rel="noopener noreferrer"
            title="Ir al menú principal"
            aria-label="Inicio"
            className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg border border-white/10 bg-white/5 hover:bg-white/10 text-xs font-medium text-slate-200 hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            <Home className="w-3.5 h-3.5 text-[#C89B3C]" />
            <span>Inicio</span>
          </a>
        </div>
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          <PWAInstallButton compact />
          <button
            type="button"
            onClick={() => setShowRules(true)}
            className="inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg border border-white/10 bg-white/5 hover:bg-white/10 text-xs font-medium text-slate-200 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <BookOpen className="w-3.5 h-3.5 text-[#C89B3C]" />
            <span>Reglamento</span>
          </button>
          <ConnectionBadge status={wsStatus} />
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 min-h-0 px-4 py-4 flex items-center justify-center overflow-y-auto thin-scroll">
        <div className="w-full max-w-4xl grid grid-cols-1 md:grid-cols-12 gap-6 items-center">
          {/* Left Hero Identity */}
          <div className="md:col-span-6 flex flex-col items-center md:items-start text-center md:text-left">
            <img
              src={ASSETS.logo}
              alt="La Resistencia: ÁVALON"
              referrerPolicy="no-referrer"
              className="w-60 sm:w-72 h-auto object-contain drop-shadow-[0_12px_30px_rgba(0,0,0,0.75)]"
            />
            <p className="mt-4 text-sm sm:text-base text-slate-300 leading-relaxed max-w-md text-balance">
              Un consejo dividido, lealtades secretas y una batalla de ingenio frente a frente.
              ¿Descubrirás a los esbirros de Mordred antes de que caiga Camelot?
            </p>
            <div className="mt-4 text-xs text-slate-400">
              5 a 10 jugadores · Smart TV como tablero + celulares como controles secretos
            </div>
          </div>

          {/* Right Action Card */}
          <div className="md:col-span-6 rounded-2xl border border-[#C89B3C]/30 bg-[#121824]/95 p-5 sm:p-6 shadow-2xl">
            {roomClosedNotice && (
              <div className="mb-4 px-3.5 py-2.5 rounded-xl border border-amber-500/40 bg-amber-950/50 text-amber-200 text-xs">
                La partida anterior fue cerrada o finalizada.
              </div>
            )}

            {errorMsg && (
              <div className="mb-4 px-3.5 py-2.5 rounded-xl border border-rose-500/40 bg-rose-950/60 text-rose-200 text-xs flex items-center justify-between gap-2">
                <span>{errorMsg}</span>
                <button
                  type="button"
                  onClick={onClearError}
                  className="font-bold px-1 cursor-pointer"
                >
                  ✕
                </button>
              </div>
            )}

            {!joinMode ? (
              <div className="space-y-3.5">
                <h2 className="font-display text-lg font-bold text-[#F5E6C4]">
                  Elige cómo vas a jugar
                </h2>

                <button
                  type="button"
                  disabled={creating}
                  onClick={handleCreateGame}
                  className="w-full p-4 rounded-xl bg-[#C89B3C] hover:bg-[#D9AC4C] text-[#0B0F17] flex items-center gap-3.5 text-left transition-colors cursor-pointer shadow-lg disabled:opacity-60"
                >
                  <div className="p-2.5 rounded-lg bg-[#0B0F17]/15 shrink-0">
                    <Monitor className="w-6 h-6" />
                  </div>
                  <div>
                    <div className="font-display font-bold text-base">
                      {creating ? 'Creando sala…' : 'Crear Nueva Partida (Smart TV)'}
                    </div>
                    <div className="text-xs text-[#0B0F17]/80 font-medium">
                      Genera el tablero principal, código QR y sala de espera
                    </div>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    onClearError();
                    setJoinMode(true);
                  }}
                  className="w-full p-4 rounded-xl border border-white/15 bg-[#171F30] hover:bg-[#1D273B] text-white flex items-center gap-3.5 text-left transition-colors cursor-pointer"
                >
                  <div className="p-2.5 rounded-lg bg-[#C89B3C]/15 text-[#C89B3C] shrink-0">
                    <Smartphone className="w-6 h-6" />
                  </div>
                  <div>
                    <div className="font-display font-bold text-base text-[#F5E6C4]">
                      Unirse a una Partida (Celular)
                    </div>
                    <div className="text-xs text-slate-300">
                      Ingresa a una sala abierta en la Smart TV con tu alias
                    </div>
                  </div>
                </button>
              </div>
            ) : (
              <form onSubmit={handleJoinSubmit} className="space-y-3.5">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="font-display text-lg font-bold text-[#F5E6C4]">
                    {viaQr ? `Entrar a la Sala ${roomCode}` : 'Unirse a Partida'}
                  </h2>
                  <button
                    type="button"
                    onClick={() => {
                      onClearError();
                      setJoinMode(false);
                    }}
                    className="text-xs text-slate-400 hover:text-white cursor-pointer"
                  >
                    ← Volver
                  </button>
                </div>

                {!viaQr && (
                  <>
                    {/* Active rooms quick list */}
                    <div>
                      <div className="flex items-center justify-between text-xs text-slate-400 mb-1.5">
                        <span>Partidas activas disponibles</span>
                        <button
                          type="button"
                          onClick={fetchActiveRooms}
                          className="inline-flex items-center gap-1 text-[#C89B3C] hover:underline cursor-pointer"
                        >
                          <RefreshCw
                            className={`w-3 h-3 ${loadingRooms ? 'animate-spin' : ''}`}
                          />
                          <span>Actualizar</span>
                        </button>
                      </div>

                      {activeRooms.length > 0 ? (
                        <div className="flex flex-wrap gap-1.5 mb-2">
                          {activeRooms.map((r) => (
                            <button
                              key={r.roomCode}
                              type="button"
                              onClick={() => setRoomCode(r.roomCode)}
                              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border text-xs cursor-pointer ${
                                roomCode.toUpperCase() === r.roomCode
                                  ? 'border-[#C89B3C] bg-[#C89B3C]/20 text-[#F5E6C4] font-bold'
                                  : 'border-white/10 bg-[#171F30] text-slate-200'
                              }`}
                            >
                              <span className="font-mono-tabular">{r.roomCode}</span>
                              <span className="text-slate-400">·</span>
                              <span className="inline-flex items-center gap-1 text-slate-300">
                                <Users className="w-3 h-3" />
                                {r.playerCount}/10
                              </span>
                            </button>
                          ))}
                        </div>
                      ) : (
                        <div className="text-[11px] text-slate-400 mb-2">
                          {loadingRooms
                            ? 'Buscando salas…'
                            : 'No hay salas abiertas aún. Crea una en la Smart TV o escribe el código.'}
                        </div>
                      )}
                    </div>

                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-xs text-slate-300 mb-1">
                          Código de Sala
                        </label>
                        <input
                          type="text"
                          required
                          maxLength={6}
                          value={roomCode}
                          onChange={(e) => setRoomCode(e.target.value.toUpperCase())}
                          placeholder="Ej. A7K2"
                          className="w-full px-3 py-2.5 rounded-xl border border-white/15 bg-[#0B0F17] text-white font-mono-tabular text-sm uppercase tracking-wider focus:outline-none focus:border-[#C89B3C]"
                        />
                      </div>
                      <div>
                        <label className="block text-xs text-slate-300 mb-1">
                          Contraseña (en TV)
                        </label>
                        <input
                          type="text"
                          inputMode="numeric"
                          required
                          maxLength={6}
                          value={password}
                          onChange={(e) => setPassword(e.target.value)}
                          placeholder="Ej. 4821"
                          className="w-full px-3 py-2.5 rounded-xl border border-white/15 bg-[#0B0F17] text-white font-mono-tabular text-sm tracking-wider focus:outline-none focus:border-[#C89B3C]"
                        />
                      </div>
                    </div>
                  </>
                )}

                <div>
                  <label className="block text-xs text-slate-300 mb-1">
                    Tu Nombre o Alias
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={18}
                    value={alias}
                    onChange={(e) => setAlias(e.target.value)}
                    placeholder="Cómo te verán en la mesa"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-white/15 bg-[#0B0F17] text-white text-sm focus:outline-none focus:border-[#C89B3C]"
                  />
                </div>

                <button
                  type="submit"
                  className="w-full py-3 rounded-xl bg-[#C89B3C] hover:bg-[#D9AC4C] text-[#0B0F17] font-display font-bold text-sm cursor-pointer shadow-lg"
                >
                  Unirse a la Partida
                </button>
              </form>
            )}
          </div>
        </div>
      </main>

      <RulesModal open={showRules} onClose={() => setShowRules(false)} />
    </div>
  );
};
