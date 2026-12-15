import React from 'react';
import { Crown, Shield, Swords, Sparkles, AlertTriangle } from 'lucide-react';
import { ASSETS, PLAYER_QUOTAS } from '../shared/avalon';
import type { GameSettings, PublicPlayer } from '../shared/avalon';

interface GameConfigPanelProps {
  players: PublicPlayer[];
  settings: GameSettings;
  onUpdateSettings: (partial: Partial<GameSettings>) => void;
  onStartGame: () => void;
  compactMobile?: boolean;
}

export const GameConfigPanel: React.FC<GameConfigPanelProps> = ({
  players,
  settings,
  onUpdateSettings,
  onStartGame,
  compactMobile = false,
}) => {
  const n = Math.min(10, Math.max(5, players.length));
  const quota = PLAYER_QUOTAS[n];
  const maxEvilSpecial = quota.evil - 1;
  const evilSelectedCount =
    (settings.includeMorgana ? 1 : 0) +
    (settings.includeMordred ? 1 : 0) +
    (settings.includeOberon ? 1 : 0);

  const percivalActive = settings.useSpecialRoles && settings.includePercival;
  const remainingPaladins = Math.max(0, quota.good - 1 - (percivalActive ? 1 : 0));
  const remainingEsbirros = Math.max(
    0,
    quota.evil - 1 - (settings.useSpecialRoles ? evilSelectedCount : 0),
  );

  const toggleSpecialPreset = (useSpecial: boolean) => {
    if (!useSpecial) {
      onUpdateSettings({
        useSpecialRoles: false,
        includePercival: false,
        includeMorgana: false,
        includeMordred: false,
        includeOberon: false,
      });
    } else {
      onUpdateSettings({
        useSpecialRoles: true,
        includePercival: true,
        includeMorgana: maxEvilSpecial >= 1,
      });
    }
  };

  const canEnableEvilRole = (currentlyEnabled: boolean) =>
    currentlyEnabled || evilSelectedCount < maxEvilSpecial;

  const balanceWarning =
    settings.useSpecialRoles && settings.includePercival && !settings.includeMorgana && n === 5
      ? 'Consejo de equilibrio: en 5 jugadores con Percival se recomienda activar a Morgana.'
      : settings.useSpecialRoles && settings.includeMordred && !settings.includeOberon && evilSelectedCount === 1 && n >= 7
        ? 'Consejo de equilibrio: Mordred suele equilibrarse mejor junto con Oberón.'
        : null;

  const baseRoleCards = [
    {
      id: 'merlin',
      title: 'Merlín',
      count: 1,
      img: ASSETS.cards.merlin,
      team: 'Bien',
      note: 'Conoce a los esbirros',
    },
    {
      id: 'paladin',
      title: 'Paladín',
      count: remainingPaladins,
      img: ASSETS.cards.paladins[0],
      team: 'Bien',
      note: 'Leal a Arturo',
    },
    {
      id: 'assassin',
      title: 'Asesino',
      count: 1,
      img: ASSETS.cards.assassin,
      team: 'Mal',
      note: 'Tiro final a Merlín',
    },
    {
      id: 'esbirro',
      title: 'Esbirro',
      count: remainingEsbirros,
      img: ASSETS.cards.esbirros[0],
      team: 'Mal',
      note: 'Sabotea gestas',
    },
  ].filter((c) => c.count > 0);

  const specialRoleOptions = [
    {
      key: 'includePercival' as const,
      title: 'Percival',
      team: 'Bien' as const,
      desc: 'Ve a Merlín y a Morgana desde el inicio para proteger al verdadero Merlín.',
      img: ASSETS.cards.percival,
      checked: settings.includePercival,
      allowed: true,
    },
    {
      key: 'includeMorgana' as const,
      title: 'Morgana',
      team: 'Mal' as const,
      desc: 'Aparece como posible Merlín ante Percival para confundir al Bien.',
      img: ASSETS.cards.morgana,
      checked: settings.includeMorgana,
      allowed: canEnableEvilRole(settings.includeMorgana),
    },
    {
      key: 'includeMordred' as const,
      title: 'Mordred',
      team: 'Mal' as const,
      desc: 'Permanece completamente oculto ante la visión de Merlín.',
      img: ASSETS.cards.mordred,
      checked: settings.includeMordred,
      allowed: canEnableEvilRole(settings.includeMordred),
    },
    {
      key: 'includeOberon' as const,
      title: 'Oberón',
      team: 'Mal' as const,
      desc: 'No conoce a los otros esbirros ni ellos saben quién es él.',
      img: ASSETS.cards.oberon,
      checked: settings.includeOberon,
      allowed: canEnableEvilRole(settings.includeOberon),
    },
  ];

  return (
    <div className={`flex flex-col ${compactMobile ? 'gap-3 pb-4' : 'gap-4'} h-full min-h-0`}>
      {/* Turn order strip */}
      <div className="shrink-0 rounded-xl border border-[#C89B3C]/25 bg-[#121824]/90 p-3.5">
        <div className="flex items-center justify-between gap-2 mb-2">
          <div className="flex items-center gap-2">
            <Crown className="w-4 h-4 text-[#C89B3C]" />
            <span className="font-display text-sm font-bold text-[#F5E6C4]">
              Orden de Turnos Aleatorio
            </span>
          </div>
          <span className="text-xs text-slate-300 tabular-nums">
            {quota.good} del Bien · {quota.evil} del Mal
          </span>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {players.map((p, idx) => (
            <div
              key={p.id}
              className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-lg text-xs border ${
                idx === 0
                  ? 'border-[#C89B3C]/60 bg-[#C89B3C]/15 text-[#F5E6C4] font-semibold'
                  : 'border-white/10 bg-white/5 text-slate-200'
              }`}
            >
              <span className="font-mono-tabular text-[#C89B3C]">{p.turnOrder}.</span>
              <span className="truncate max-w-[110px]">{p.name}</span>
              {idx === 0 && <span className="text-[10px] text-[#C89B3C]">1.er Líder</span>}
            </div>
          ))}
        </div>
      </div>

      {/* Roles and Optional Rules grid */}
      <div
        className={`grid ${
          compactMobile ? 'grid-cols-1 gap-3' : 'grid-cols-2 gap-4'
        } flex-1 min-h-0`}
      >
        {/* Left: Roles */}
        <div className="rounded-xl border border-white/10 bg-[#121824]/90 p-4 flex flex-col justify-between min-h-0 overflow-y-auto thin-scroll">
          <div>
            <div className="flex items-center justify-between gap-2 mb-2.5">
              <div className="flex items-center gap-2">
                <Shield className="w-4 h-4 text-sky-400" />
                <h3 className="font-display text-sm font-bold text-[#F5E6C4]">
                  Configuración de Personajes
                </h3>
              </div>
              <span className="text-[11px] text-slate-400 tabular-nums">
                {n} cartas en juego
              </span>
            </div>

            {/* Segmented Mode */}
            <div className="grid grid-cols-2 gap-1 p-1 rounded-lg bg-[#0A0E16] border border-white/10 mb-2.5">
              <button
                type="button"
                onClick={() => toggleSpecialPreset(false)}
                className={`py-2 px-2 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                  !settings.useSpecialRoles
                    ? 'bg-[#C89B3C] text-[#0B0F17]'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Roles Normales
              </button>
              <button
                type="button"
                onClick={() => toggleSpecialPreset(true)}
                className={`py-2 px-2 rounded-md text-xs font-semibold transition-colors cursor-pointer ${
                  settings.useSpecialRoles
                    ? 'bg-[#C89B3C] text-[#0B0F17]'
                    : 'text-slate-300 hover:text-white'
                }`}
              >
                Roles Especiales
              </button>
            </div>

            <p className="text-[11px] text-slate-400 mb-3">
              {!settings.useSpecialRoles
                ? 'Modo clásico ideal para primeras partidas: solo juegan Merlín, Asesino, Paladines y Esbirros.'
                : `Agrega habilidades extra. Puedes incluir hasta ${maxEvilSpecial} ${
                    maxEvilSpecial === 1 ? 'especial del Mal' : 'especiales del Mal'
                  }.`}
            </p>

            {/* Base deck cards with thumbnails (always visible in both modes) */}
            <div className="mb-3">
              <div className="text-[11px] font-semibold text-slate-300 mb-1.5">
                {settings.useSpecialRoles
                  ? 'Cartas base en el mazo:'
                  : 'Mazo de personajes para esta partida:'}
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                {baseRoleCards.map((card) => (
                  <div
                    key={card.id}
                    className={`rounded-lg border p-1.5 flex items-center gap-2 ${
                      card.team === 'Bien'
                        ? 'border-sky-500/25 bg-sky-950/20'
                        : 'border-rose-500/25 bg-rose-950/20'
                    }`}
                  >
                    <img
                      src={card.img}
                      alt={card.title}
                      referrerPolicy="no-referrer"
                      className="w-8 aspect-[2/3] rounded object-cover shrink-0 border border-white/15"
                    />
                    <div className="min-w-0">
                      <div className="text-[11px] font-bold text-white truncate">
                        {card.title}
                      </div>
                      <div
                        className={`text-[10px] font-semibold tabular-nums ${
                          card.team === 'Bien' ? 'text-sky-300' : 'text-rose-300'
                        }`}
                      >
                        ×{card.count} · {card.team}
                      </div>
                    </div>
                  </div>
                ))}
              </div>
            </div>

            {/* Special role toggles with card thumbnails */}
            {settings.useSpecialRoles && (
              <div className="space-y-2">
                <div className="text-[11px] font-semibold text-slate-300">
                  Roles Especiales Opcionales ({evilSelectedCount}/{maxEvilSpecial} del Mal):
                </div>

                {specialRoleOptions.map((item) => (
                  <label
                    key={item.key}
                    className={`flex items-center justify-between gap-2.5 p-2 rounded-xl border transition-colors ${
                      item.checked
                        ? item.team === 'Bien'
                          ? 'border-sky-400/50 bg-sky-950/35 cursor-pointer'
                          : 'border-rose-400/50 bg-rose-950/35 cursor-pointer'
                        : item.allowed
                          ? 'bg-white/5 border-white/10 cursor-pointer hover:border-white/25'
                          : 'bg-white/[0.02] border-white/5 opacity-45 cursor-not-allowed'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <img
                        src={item.img}
                        alt={item.title}
                        referrerPolicy="no-referrer"
                        className="w-9 aspect-[2/3] rounded-md object-cover shrink-0 border border-white/20 shadow"
                      />
                      <div className="min-w-0">
                        <div
                          className={`text-xs font-bold ${
                            item.team === 'Bien' ? 'text-sky-300' : 'text-rose-300'
                          }`}
                        >
                          {item.title} ({item.team})
                        </div>
                        <div className="text-[11px] text-slate-300 leading-snug">
                          {item.desc}
                        </div>
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      disabled={!item.allowed}
                      checked={item.checked}
                      onChange={(e) => onUpdateSettings({ [item.key]: e.target.checked })}
                      className="w-4 h-4 accent-[#C89B3C] cursor-pointer disabled:cursor-not-allowed shrink-0"
                    />
                  </label>
                ))}
              </div>
            )}
          </div>

          {balanceWarning && (
            <div className="mt-3 flex items-start gap-2 p-2.5 rounded-lg bg-amber-950/50 border border-amber-500/30 text-[11px] text-amber-200">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-400" />
              <span>{balanceWarning}</span>
            </div>
          )}
        </div>

        {/* Right: Rules */}
        <div className="rounded-xl border border-white/10 bg-[#121824]/90 p-4 flex flex-col justify-between gap-3 min-h-0 overflow-y-auto thin-scroll">
          <div className="space-y-3">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#C89B3C]" />
              <h3 className="font-display text-sm font-bold text-[#F5E6C4]">
                Reglas de la Partida
              </h3>
            </div>

            {/* Regla de 2 fracasos: solo aplica con 7 o más jugadores */}
            {n >= 7 && (
              <div className="rounded-xl border border-[#C89B3C]/25 bg-[#0D131E] p-3 space-y-2">
                <div>
                  <div className="text-xs font-bold text-[#F5E6C4]">
                    ¿Cuántos fracasos sabotean las gestas finales?
                  </div>
                  <p className="text-[11px] text-slate-400 mt-0.5 leading-snug">
                    En las gestas 1, 2 y 3 basta 1 Fracaso para fallar. En partidas de 7 a 10
                    jugadores, decide si la 5.ª gesta también exige 2 Fracasos:
                  </p>
                </div>

                <div className="grid grid-cols-2 gap-1.5">
                  <button
                    type="button"
                    onClick={() => onUpdateSettings({ twoFailsRule: 'official' })}
                    className={`p-2 rounded-lg border text-left transition-colors cursor-pointer ${
                      settings.twoFailsRule === 'official'
                        ? 'border-[#C89B3C] bg-[#C89B3C] text-[#0B0F17]'
                        : 'border-white/10 bg-white/5 text-slate-200 hover:border-white/25'
                    }`}
                  >
                    <div className="text-xs font-bold">Reglamento Oficial</div>
                    <div
                      className={`text-[10px] mt-0.5 leading-tight ${
                        settings.twoFailsRule === 'official' ? 'text-[#0B0F17]/80' : 'text-slate-400'
                      }`}
                    >
                      Solo la 4.ª gesta exige 2 fracasos (la 5.ª falla con 1).
                    </div>
                  </button>

                  <button
                    type="button"
                    onClick={() => onUpdateSettings({ twoFailsRule: 'custom' })}
                    className={`p-2 rounded-lg border text-left transition-colors cursor-pointer ${
                      settings.twoFailsRule === 'custom'
                        ? 'border-[#C89B3C] bg-[#C89B3C] text-[#0B0F17]'
                        : 'border-white/10 bg-white/5 text-slate-200 hover:border-white/25'
                    }`}
                  >
                    <div className="text-xs font-bold">Variante (4.ª y 5.ª)</div>
                    <div
                      className={`text-[10px] mt-0.5 leading-tight ${
                        settings.twoFailsRule === 'custom' ? 'text-[#0B0F17]/80' : 'text-slate-400'
                      }`}
                    >
                      Tanto la 4.ª como la 5.ª gesta exigen 2 fracasos.
                    </div>
                  </button>
                </div>
              </div>
            )}

            <label className="flex items-center justify-between gap-3 p-3 rounded-xl bg-white/5 border border-white/10 cursor-pointer hover:border-white/20">
              <div className="flex items-center gap-2.5 min-w-0">
                <img
                  src={ASSETS.tokens.ladyOfLake}
                  alt="La Dama del Lago"
                  referrerPolicy="no-referrer"
                  className="w-8 h-11 rounded object-cover shrink-0 border border-emerald-400/35"
                />
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[#F5E6C4]">La Dama del Lago</div>
                  <div className="text-[11px] text-slate-400 leading-snug">
                    Tras completar las gestas 2, 3 y 4, un jugador investiga en secreto la lealtad
                    (Bien o Mal) de otro. Recomendado con 7+ jugadores.
                  </div>
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.ladyOfLake}
                onChange={(e) => onUpdateSettings({ ladyOfLake: e.target.checked })}
                className="w-4 h-4 accent-[#C89B3C] cursor-pointer shrink-0"
              />
            </label>

            <label className="flex items-center justify-between gap-3 p-3 rounded-xl bg-white/5 border border-white/10 cursor-pointer hover:border-white/20">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-[#F5E6C4]">
                  Elección de Objetivo o Misión
                </div>
                <div className="text-[11px] text-slate-400 leading-snug">
                  El Líder decide qué gesta intentar en cada ronda (sin seguir el orden 1→5). La
                  5.ª gesta solo se desbloquea tras lograr 2 éxitos.
                </div>
              </div>
              <input
                type="checkbox"
                checked={settings.questTargeting}
                onChange={(e) => onUpdateSettings({ questTargeting: e.target.checked })}
                className="w-4 h-4 accent-[#C89B3C] cursor-pointer shrink-0"
              />
            </label>
          </div>

          <button
            type="button"
            onClick={onStartGame}
            className="w-full py-3.5 px-4 rounded-xl bg-[#C89B3C] hover:bg-[#D9AC4C] text-[#0B0F17] font-display font-bold text-sm tracking-wide flex items-center justify-center gap-2 shadow-lg cursor-pointer transition-colors shrink-0"
          >
            <Swords className="w-4 h-4" />
            <span>Repartir Roles y Comenzar</span>
          </button>
        </div>
      </div>
    </div>
  );
};
