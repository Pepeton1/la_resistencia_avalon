export type RoleId =
  | 'merlin'
  | 'percival'
  | 'paladin'
  | 'assassin'
  | 'morgana'
  | 'mordred'
  | 'oberon'
  | 'esbirro';

export type Loyalty = 'ARTHUR' | 'MORDRED';

export type TwoFailsRule = 'official' | 'custom';

export type GamePhase =
  | 'LOBBY'
  | 'CONFIGURING'
  | 'ROLE_REVEAL'
  | 'TEAM_SELECTION'
  | 'TEAM_VOTE'
  | 'VOTE_SUSPENSE'
  | 'VOTE_REVEAL'
  | 'QUEST_EXECUTION'
  | 'QUEST_REVEAL'
  | 'LADY_OF_LAKE'
  | 'ASSASSINATION'
  | 'GAME_OVER';

export type WinReason =
  | 'GOOD_MISSIONS'
  | 'EVIL_MISSIONS'
  | 'EVIL_FIVE_REJECTIONS'
  | 'EVIL_ASSASSINATION';

export interface GameSettings {
  useSpecialRoles: boolean;
  includePercival: boolean;
  includeMorgana: boolean;
  includeMordred: boolean;
  includeOberon: boolean;
  twoFailsRule: TwoFailsRule;
  ladyOfLake: boolean;
  questTargeting: boolean;
}

export interface QuestRecord {
  questNumber: number; // 1..5
  requiredPlayers: number;
  failsRequired: number;
  status: 'pending' | 'active' | 'success' | 'fail';
  successCount?: number;
  failCount?: number;
  revealedCards?: Array<'success' | 'fail'>;
  leaderName?: string;
  teamNames?: string[];
}

export interface HistoryEntry {
  id: string;
  roundIndex: number;
  questNumber: number;
  leaderId: string;
  leaderName: string;
  teamIds: string[];
  teamNames: string[];
  votes: Array<{ playerId: string; playerName: string; vote: 'approve' | 'reject' }>;
  approved: boolean;
  questOutcome?: 'success' | 'fail';
  successCount?: number;
  failCount?: number;
}

export interface PublicPlayer {
  id: string;
  name: string;
  turnOrder: number; // 1..N
  connected: boolean;
  isHost: boolean;
  roleConfirmed: boolean;
  hasVoted: boolean;
  hasSubmittedQuest: boolean;
  hasUsedLady: boolean;
  // Revealed only in GAME_OVER:
  role?: RoleId;
  roleLabel?: string;
  roleCard?: string;
  loyalty?: Loyalty;
}

export interface LadyOfLakeState {
  holderId: string;
  usesCount: number; // max 3 (after quests 2, 3, 4)
  step: 'choose_target' | 'holder_view_result';
  targetId?: string;
  passedLoyalty?: Loyalty;
}

export interface PrivatePlayerKnowledge {
  playerId: string;
  role: RoleId;
  roleLabel: string;
  roleDescription: string;
  roleCard: string;
  loyalty: Loyalty;
  loyaltyLabel: string;
  loyaltyCard: string;
  knownEvilNames: string[];
  merlinCandidates: string[]; // For Percival
  notes: string[];
  strategicTip: string;
}

export interface PublicRoomState {
  roomCode: string;
  password: string;
  phase: GamePhase;
  settings: GameSettings;
  players: PublicPlayer[];
  leaderIndex: number; // 0..N-1 into turn-ordered players
  activeQuestNumber: number | null; // 1..5
  completedQuestsCount: number;
  voteTrack: number; // 1..5 (consecutive rejections + 1, so 1 means 0 rejections so far, 5 means 4 rejections so far)
  consecutiveRejections: number; // 0..5
  proposedTeamIds: string[];
  voteReveals: Array<{ playerId: string; playerName: string; vote: 'approve' | 'reject' }>;
  voteApproved: boolean | null;
  voteRevealEndsAt: number | null;
  questRevealedCards: Array<'success' | 'fail'>;
  questRevealStep: number; // How many cards have been flipped so far on TV
  questOutcome: 'success' | 'fail' | null;
  quests: QuestRecord[];
  ladyOfLake: LadyOfLakeState | null;
  assassinatedPlayerId: string | null;
  winner: Loyalty | null;
  winReason: WinReason | null;
  history: HistoryEntry[];
  rematchPromptActive: boolean;
  updatedAt: number;
}

export const ASSETS = {
  logo: '/assets/aistudio/Logo_Avalon_12beb517.png',
  boardsCustom: {
    5: '/assets/aistudio/Tablero_5_personas_6bf41604.jpg',
    6: '/assets/aistudio/Tablero_6_personas_6f4524a3.jpg',
    7: '/assets/aistudio/Tablero_7_personas_6b6affcc.jpg',
    8: '/assets/aistudio/Tablero_8_personas_b65abfdb.jpg',
    9: '/assets/aistudio/Tablero_9_personas_e7320adc.jpg',
    10: '/assets/aistudio/Tablero_10_personas_c5952598.jpg',
  } as Record<number, string>,
  boardsOfficial: {
    5: '/assets/aistudio/Tablero_5_personas_reglamento_ea2de856.jpg',
    6: '/assets/aistudio/Tablero_6_personas_reglamento_f6f398cd.jpg',
    7: '/assets/aistudio/Tablero_7_personas_reglamento_a92e77ce.jpg',
    8: '/assets/aistudio/Tablero_8_personas_reglamento_168dfc63.jpg',
    9: '/assets/aistudio/Tablero_9_personas_reglamento_cb48e3aa.jpg',
    10: '/assets/aistudio/Tablero_10_personas_reglamento_faf90741.jpg',
  } as Record<number, string>,
  tokens: {
    missionActive: '/assets/aistudio/Indicador_mision_actual_efda874d.png',
    missionSuccess: '/assets/aistudio/Indicador_mision_exito_204bdb59.png',
    missionFail: '/assets/aistudio/Indicador_mision_fracaso_a46c1b1e.png',
    voteTrack: '/assets/aistudio/Indicador_votacion_37089f27.png',
    leader: '/assets/aistudio/Distintivo_lider_b2dbd34f.png',
    team: '/assets/aistudio/Distintivo_equipo_643aec3c.png',
    ladyOfLake: '/assets/aistudio/Carta_dama_c89b8223.png',
  },
  cards: {
    roleBack: '/assets/aistudio/Carta_personaje_reverso_e361c22d.png',
    loyaltyArthur: '/assets/aistudio/Carta_faccion_Arturo_f0e8111d.png',
    loyaltyMordred: '/assets/aistudio/Carta_faccion_Mordred_4390dcaa.png',
    voteApprove: '/assets/aistudio/Carta_voto_aprobado_1fcf6f2f.png',
    voteReject: '/assets/aistudio/Carta_voto_rechazado_b72be68e.png',
    voteBack: '/assets/aistudio/Carta_voto_reverso_c6f28643.png',
    missionSuccess: '/assets/aistudio/Carta_mision_exito_a9147c80.png',
    missionFail: '/assets/aistudio/Carta_mision_fracaso_95e0e572.png',
    missionBack: '/assets/aistudio/Carta_mision_reverso_073a0f30.png',
    merlin: '/assets/aistudio/Carta_personaje_merlin_6f4420f0.png',
    percival: '/assets/aistudio/Carta_personaje_percival_13675616.png',
    assassin: '/assets/aistudio/Carta_personaje_assassin_44b23fc3.png',
    morgana: '/assets/aistudio/Carta_personaje_morgana_9d6fd685.png',
    mordred: '/assets/aistudio/Carta_personaje_mordred_2c2711bc.png',
    oberon: '/assets/aistudio/Carta_personaje_oberon_9f67c000.png',
    paladins: [
      '/assets/aistudio/Carta_personaje_paladin1_4758a2f5.png',
      '/assets/aistudio/Carta_personaje_paladin2_83659562.png',
      '/assets/aistudio/Carta_personaje_paladin3_2b92fa85.png',
      '/assets/aistudio/Carta_personaje_paladin4_bf5be754.png',
      '/assets/aistudio/Carta_personaje_paladin5_0c7202f1.png',
    ],
    esbirros: [
      '/assets/aistudio/Carta_personaje_esbirro1_f192360e.png',
      '/assets/aistudio/Carta_personaje_esbirro2_14aaf6c0.png',
      '/assets/aistudio/Carta_personaje_esbirro3_7d9f64d3.png',
    ],
  },
};

export const PLAYER_QUOTAS: Record<number, { good: number; evil: number; questSizes: number[] }> = {
  5: { good: 3, evil: 2, questSizes: [2, 3, 2, 3, 3] },
  6: { good: 4, evil: 2, questSizes: [2, 3, 4, 3, 4] },
  7: { good: 4, evil: 3, questSizes: [2, 3, 3, 4, 4] },
  8: { good: 5, evil: 3, questSizes: [3, 4, 4, 5, 5] },
  9: { good: 6, evil: 3, questSizes: [3, 4, 4, 5, 5] },
  10: { good: 6, evil: 4, questSizes: [3, 4, 4, 5, 5] },
};

export const STRATEGIC_TIPS_GOOD = [
  'Presta atención a la conducta y comunicación no verbal de los demás jugadores; puede darte pistas de sus intenciones.',
  'Ralentiza el juego y analiza cada voto. Los Paladines buscan certeza; los Esbirros suelen querer que el grupo se apresure.',
  'Observa quién será el próximo líder en el orden de turnos para evitar quedar forzado a aprobar a un sospechoso.',
  'Recuerda que todos dirán ser leales a Arturo. Usa los votos públicos para descubrir incoherencias en los argumentos.',
  'Cruza quién propuso cada equipo, quién votó a favor y si la misión falló: si una misión limpia se repite con un cambio mínimo, vigila al nuevo integrante.',
  'Mantén una lógica coherente al votar; que alguien desconfíe de ti no significa que seas del Mal.',
];

export const STRATEGIC_TIPS_OBERON = [
  'Eres Oberón: juegas para el Mal, pero no conoces a tus aliados ni ellos te conocen a ti.',
  'Observa con atención quién aprueba equipos sospechosos o quién parece coordinarse en las discusiones para identificar a los otros Esbirros.',
  'Participa con calma en el debate como si fueras un Paladín analítico para que ni Merlín ni el grupo te descarten pronto.',
];

export const ROLE_META: Record<
  RoleId,
  { label: string; loyalty: Loyalty; description: string }
> = {
  merlin: {
    label: 'Merlín',
    loyalty: 'ARTHUR',
    description: 'Conoce a todos los esbirros del Mal (excepto a Mordred), pero debe ocultar su identidad o el Asesino le dará muerte al final.',
  },
  percival: {
    label: 'Percival',
    loyalty: 'ARTHUR',
    description: 'Identifica a Merlín desde el inicio para protegerlo, aunque Morgana puede suplantar esa visión.',
  },
  paladin: {
    label: 'Leal Paladín de Arturo',
    loyalty: 'ARTHUR',
    description: 'Desconoce la identidad de los demás jugadores. Debe deducir en quién confiar mediante los votos y las gestas.',
  },
  assassin: {
    label: 'Asesino',
    loyalty: 'MORDRED',
    description: 'Esbirro de Mordred. Si el Bien logra 3 gestas exitosas, tiene una última oportunidad ejecutando a quien crea que es Merlín.',
  },
  morgana: {
    label: 'Morgana',
    loyalty: 'MORDRED',
    description: 'Se hace pasar por Merlín ante los ojos de Percival para sembrar duda y confusión.',
  },
  mordred: {
    label: 'Mordred',
    loyalty: 'MORDRED',
    description: 'Líder oculto de los esbirros. Su identidad permanece invisible para Merlín al iniciar la partida.',
  },
  oberon: {
    label: 'Oberón',
    loyalty: 'MORDRED',
    description: 'Agente solitario del Mal. No conoce a los otros esbirros ni se revela ante ellos (aunque Merlín sí lo ve).',
  },
  esbirro: {
    label: 'Esbirro de Mordred',
    loyalty: 'MORDRED',
    description: 'Conoce a los demás esbirros (excepto a Oberón) y busca sabotear tres gestas o forzar cinco rechazos consecutivos.',
  },
};

export function getQuestFailsRequired(
  playerCount: number,
  questNumber: number,
  twoFailsRule: TwoFailsRule,
): number {
  if (playerCount < 7) return 1;
  if (twoFailsRule === 'official') {
    return questNumber === 4 ? 2 : 1;
  }
  return questNumber === 4 || questNumber === 5 ? 2 : 1;
}

export function getBoardImage(playerCount: number, twoFailsRule: TwoFailsRule): string {
  const clamped = Math.min(10, Math.max(5, playerCount));
  return twoFailsRule === 'official'
    ? ASSETS.boardsOfficial[clamped]
    : ASSETS.boardsCustom[clamped];
}
