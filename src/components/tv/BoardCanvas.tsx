import React from 'react';
import { ASSETS, getBoardImage } from '../../shared/avalon';
import type { PublicRoomState } from '../../shared/avalon';

interface BoardCanvasProps {
  room: PublicRoomState;
}

const CAMPAIGN_CENTERS = [
  { x: 11.2, y: 50.5, subX: 18.2, subY: 61.5 },
  { x: 30.6, y: 50.5, subX: 37.6, subY: 61.5 },
  { x: 50.0, y: 50.5, subX: 57.0, subY: 61.5 },
  { x: 69.4, y: 50.5, subX: 76.4, subY: 61.5 },
  { x: 88.8, y: 50.5, subX: 94.2, subY: 61.5 },
];

const VOTE_CENTERS = [
  { x: 10.3, y: 85.2 },
  { x: 24.1, y: 85.2 },
  { x: 37.9, y: 85.2 },
  { x: 51.7, y: 85.2 },
  { x: 65.5, y: 85.2 },
];

export const BoardCanvas: React.FC<BoardCanvasProps> = ({ room }) => {
  const playerCount = Math.min(10, Math.max(5, room.players.length || 5));
  const boardUrl = getBoardImage(playerCount, room.settings.twoFailsRule);
  const voteIdx = Math.min(4, Math.max(0, (room.voteTrack || 1) - 1));

  return (
    <div className="relative w-full h-full flex items-center justify-center min-h-0">
      <div className="relative h-full max-h-full max-w-full aspect-[3/2] rounded-2xl overflow-hidden border border-[#C89B3C]/35 shadow-2xl bg-[#0D131F]">
        <img
          src={boardUrl}
          alt={`Tablero de Ávalon para ${playerCount} jugadores`}
          referrerPolicy="no-referrer"
          className="w-full h-full object-cover select-none"
        />

        {/* Subtle vignette for token legibility */}
        <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/35 via-transparent to-black/20" />

        {/* Quest tokens (Success / Fail / Active) */}
        {room.quests.map((quest, idx) => {
          const pos = CAMPAIGN_CENTERS[idx];
          if (!pos) return null;
          const isActive = room.activeQuestNumber === quest.questNumber;

          return (
            <React.Fragment key={quest.questNumber}>
              {quest.status === 'success' && (
                <div
                  style={{ left: `${pos.x}%`, top: `${pos.y}%` }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 w-[15.5%] aspect-square pointer-events-none transition-transform duration-300"
                >
                  <img
                    src={ASSETS.tokens.missionSuccess}
                    alt={`Gesta ${quest.questNumber} Exitosa`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-contain drop-shadow-[0_6px_14px_rgba(37,99,235,0.65)]"
                  />
                </div>
              )}

              {quest.status === 'fail' && (
                <div
                  style={{ left: `${pos.x}%`, top: `${pos.y}%` }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 w-[15.5%] aspect-square pointer-events-none transition-transform duration-300"
                >
                  <img
                    src={ASSETS.tokens.missionFail}
                    alt={`Gesta ${quest.questNumber} Fracasada`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-contain drop-shadow-[0_6px_14px_rgba(220,38,38,0.65)]"
                  />
                </div>
              )}

              {isActive && quest.status !== 'success' && quest.status !== 'fail' && (
                <div
                  style={{ left: `${pos.subX}%`, top: `${pos.subY}%` }}
                  className="absolute -translate-x-1/2 -translate-y-1/2 w-[8.5%] aspect-square pointer-events-none"
                >
                  <img
                    src={ASSETS.tokens.missionActive}
                    alt={`Gesta ${quest.questNumber} en curso`}
                    referrerPolicy="no-referrer"
                    className="w-full h-full object-contain drop-shadow-[0_0_12px_rgba(234,179,8,0.85)]"
                  />
                </div>
              )}
            </React.Fragment>
          );
        })}

        {/* Vote Track Token (1..5) */}
        <div
          style={{ left: `${VOTE_CENTERS[voteIdx].x}%`, top: `${VOTE_CENTERS[voteIdx].y}%` }}
          className="absolute -translate-x-1/2 -translate-y-1/2 w-[10.5%] aspect-square pointer-events-none transition-all duration-500 ease-out"
        >
          <img
            src={ASSETS.tokens.voteTrack}
            alt={`Marcador de votación ${room.voteTrack}`}
            referrerPolicy="no-referrer"
            className="w-full h-full object-contain drop-shadow-[0_6px_14px_rgba(0,0,0,0.8)]"
          />
        </div>
      </div>
    </div>
  );
};
