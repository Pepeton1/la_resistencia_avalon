import crypto from 'node:crypto';
import {
  ASSETS,
  PLAYER_QUOTAS,
  ROLE_META,
  STRATEGIC_TIPS_GOOD,
  STRATEGIC_TIPS_OBERON,
  getQuestFailsRequired,
} from '../src/shared/avalon.ts';
import type {
  GamePhase,
  GameSettings,
  HistoryEntry,
  LadyOfLakeState,
  Loyalty,
  PrivatePlayerKnowledge,
  PublicPlayer,
  PublicRoomState,
  QuestRecord,
  RoleId,
  WinReason,
} from '../src/shared/avalon.ts';

export interface InternalPlayer {
  id: string;
  token: string;
  name: string;
  turnOrder: number;
  connected: boolean;
  isHost: boolean;
  roleConfirmed: boolean;
  role?: RoleId;
  roleCard?: string;
  loyalty?: Loyalty;
  loyaltyCard?: string;
  strategicTip?: string;
  currentVote?: 'approve' | 'reject';
  currentQuestCard?: 'success' | 'fail';
  hasUsedLady: boolean;
}

export interface InternalRoom {
  roomCode: string;
  password: string;
  phase: GamePhase;
  settings: GameSettings;
  players: InternalPlayer[];
  leaderIndex: number;
  activeQuestNumber: number | null;
  completedQuestsCount: number;
  voteTrack: number;
  consecutiveRejections: number;
  proposedTeamIds: string[];
  voteReveals: Array<{ playerId: string; playerName: string; vote: 'approve' | 'reject' }>;
  voteApproved: boolean | null;
  voteRevealEndsAt: number | null;
  questRevealedCards: Array<'success' | 'fail'>;
  questRevealStep: number;
  questOutcome: 'success' | 'fail' | null;
  quests: QuestRecord[];
  ladyOfLake: LadyOfLakeState | null;
  assassinatedPlayerId: string | null;
  winner: Loyalty | null;
  winReason: WinReason | null;
  history: HistoryEntry[];
  rematchPromptActive: boolean;
  createdAt: number;
  updatedAt: number;
}

function shuffle<T>(items: T[]): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = crypto.randomInt(0, i + 1);
    const tmp = arr[i];
    arr[i] = arr[j];
    arr[j] = tmp;
  }
  return arr;
}

export function generateRoomCode(existingCodes: Set<string>): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  for (let attempt = 0; attempt < 50; attempt++) {
    let code = '';
    for (let i = 0; i < 4; i++) {
      code += chars[crypto.randomInt(0, chars.length)];
    }
    if (!existingCodes.has(code)) return code;
  }
  return crypto.randomBytes(2).toString('hex').toUpperCase();
}

export function generatePassword(): string {
  return String(crypto.randomInt(1000, 10000));
}

export function createDefaultSettings(): GameSettings {
  return {
    useSpecialRoles: false,
    includePercival: false,
    includeMorgana: false,
    includeMordred: false,
    includeOberon: false,
    twoFailsRule: 'official',
    ladyOfLake: false,
    questTargeting: false,
  };
}

export function createRoom(existingCodes: Set<string>): InternalRoom {
  const now = Date.now();
  return {
    roomCode: generateRoomCode(existingCodes),
    password: generatePassword(),
    phase: 'LOBBY',
    settings: createDefaultSettings(),
    players: [],
    leaderIndex: 0,
    activeQuestNumber: null,
    completedQuestsCount: 0,
    voteTrack: 1,
    consecutiveRejections: 0,
    proposedTeamIds: [],
    voteReveals: [],
    voteApproved: null,
    voteRevealEndsAt: null,
    questRevealedCards: [],
    questRevealStep: 0,
    questOutcome: null,
    quests: buildInitialQuests(5, 'official'),
    ladyOfLake: null,
    assassinatedPlayerId: null,
    winner: null,
    winReason: null,
    history: [],
    rematchPromptActive: false,
    createdAt: now,
    updatedAt: now,
  };
}

export function buildInitialQuests(playerCount: number, twoFailsRule: GameSettings['twoFailsRule']): QuestRecord[] {
  const clamped = Math.min(10, Math.max(5, playerCount));
  const quota = PLAYER_QUOTAS[clamped];
  return quota.questSizes.map((size, idx) => {
    const qNum = idx + 1;
    return {
      questNumber: qNum,
      requiredPlayers: size,
      failsRequired: getQuestFailsRequired(clamped, qNum, twoFailsRule),
      status: 'pending',
    };
  });
}

export function sanitizeSettingsForPlayerCount(settings: GameSettings, playerCount: number): GameSettings {
  const clamped = Math.min(10, Math.max(5, playerCount));
  const quota = PLAYER_QUOTAS[clamped];
  const maxGoodSpecial = quota.good - 1; // Merlin is mandatory
  const maxEvilSpecial = quota.evil - 1; // Assassin is mandatory

  const next: GameSettings = { ...settings };
  if (!next.useSpecialRoles) {
    next.includePercival = false;
    next.includeMorgana = false;
    next.includeMordred = false;
    next.includeOberon = false;
    return next;
  }

  if (maxGoodSpecial < 1) {
    next.includePercival = false;
  }

  // Enforce evil special role slots
  let evilUsed = 0;
  const evilFlags: Array<'includeMorgana' | 'includeMordred' | 'includeOberon'> = [
    'includeMorgana',
    'includeMordred',
    'includeOberon',
  ];
  for (const key of evilFlags) {
    if (next[key]) {
      if (evilUsed < maxEvilSpecial) {
        evilUsed++;
      } else {
        next[key] = false;
      }
    }
  }
  return next;
}

export function addOrReconnectPlayer(
  room: InternalRoom,
  name: string,
  playerToken?: string,
): { player: InternalPlayer; isReconnect: boolean; error?: string } {
  const cleanName = name.trim().slice(0, 18);

  if (playerToken) {
    const existingByToken = room.players.find((p) => p.token === playerToken);
    if (existingByToken) {
      existingByToken.connected = true;
      if (cleanName && room.phase === 'LOBBY') {
        existingByToken.name = cleanName;
      }
      room.updatedAt = Date.now();
      return { player: existingByToken, isReconnect: true };
    }
  }

  if (room.phase !== 'LOBBY') {
    return {
      player: null as unknown as InternalPlayer,
      isReconnect: false,
      error: 'La partida ya está en curso y no acepta nuevos jugadores.',
    };
  }

  if (!cleanName) {
    return {
      player: null as unknown as InternalPlayer,
      isReconnect: false,
      error: 'Ingresa un nombre o alias válido.',
    };
  }

  if (room.players.length >= 10) {
    return {
      player: null as unknown as InternalPlayer,
      isReconnect: false,
      error: 'La sala alcanzó el límite máximo de 10 jugadores.',
    };
  }

  const duplicate = room.players.some(
    (p) => p.name.toLowerCase() === cleanName.toLowerCase(),
  );
  if (duplicate) {
    return {
      player: null as unknown as InternalPlayer,
      isReconnect: false,
      error: 'Ya existe un jugador con ese alias en esta sala.',
    };
  }

  const newPlayer: InternalPlayer = {
    id: crypto.randomUUID(),
    token: crypto.randomBytes(24).toString('hex'),
    name: cleanName,
    turnOrder: room.players.length + 1,
    connected: true,
    isHost: room.players.length === 0,
    roleConfirmed: false,
    hasUsedLady: false,
  };

  room.players.push(newPlayer);
  room.rematchPromptActive = false;
  room.quests = buildInitialQuests(room.players.length, room.settings.twoFailsRule);
  room.updatedAt = Date.now();
  return { player: newPlayer, isReconnect: false };
}

export function removeLobbyPlayer(room: InternalRoom, playerId: string): boolean {
  if (room.phase !== 'LOBBY') return false;
  const idx = room.players.findIndex((p) => p.id === playerId);
  if (idx === -1) return false;
  const wasHost = room.players[idx].isHost;
  room.players.splice(idx, 1);
  room.players.forEach((p, i) => {
    p.turnOrder = i + 1;
    if (wasHost && i === 0) {
      p.isHost = true;
    }
  });
  room.quests = buildInitialQuests(room.players.length, room.settings.twoFailsRule);
  room.updatedAt = Date.now();
  return true;
}

export function enterConfiguration(room: InternalRoom): { ok: boolean; error?: string } {
  if (room.phase !== 'LOBBY') {
    return { ok: false, error: 'La partida no está en el lobby.' };
  }
  if (room.players.length < 5 || room.players.length > 10) {
    return { ok: false, error: 'Se requieren entre 5 y 10 jugadores para comenzar.' };
  }

  // Shuffle players to define randomized turn order for Leader crown
  const shuffled = shuffle(room.players);
  shuffled.forEach((p, idx) => {
    p.turnOrder = idx + 1;
  });
  room.players = shuffled;
  room.leaderIndex = 0;
  room.settings = sanitizeSettingsForPlayerCount(room.settings, room.players.length);
  room.quests = buildInitialQuests(room.players.length, room.settings.twoFailsRule);
  room.phase = 'CONFIGURING';
  room.updatedAt = Date.now();
  return { ok: true };
}

export function updateSettings(room: InternalRoom, nextSettings: Partial<GameSettings>): boolean {
  if (room.phase !== 'CONFIGURING') return false;
  const merged: GameSettings = { ...room.settings, ...nextSettings };
  room.settings = sanitizeSettingsForPlayerCount(merged, room.players.length);
  room.quests = buildInitialQuests(room.players.length, room.settings.twoFailsRule);
  room.updatedAt = Date.now();
  return true;
}

export function startGameAssignRoles(room: InternalRoom): { ok: boolean; error?: string } {
  if (room.phase !== 'CONFIGURING') {
    return { ok: false, error: 'La partida no está en fase de configuración.' };
  }
  const n = room.players.length;
  if (n < 5 || n > 10) {
    return { ok: false, error: 'Cantidad inválida de jugadores.' };
  }

  const quota = PLAYER_QUOTAS[n];
  const settings = sanitizeSettingsForPlayerCount(room.settings, n);
  room.settings = settings;

  // Build role deck
  const goodDeck: RoleId[] = ['merlin'];
  if (settings.useSpecialRoles && settings.includePercival && goodDeck.length < quota.good) {
    goodDeck.push('percival');
  }
  while (goodDeck.length < quota.good) {
    goodDeck.push('paladin');
  }

  const evilDeck: RoleId[] = ['assassin'];
  if (settings.useSpecialRoles && settings.includeMorgana && evilDeck.length < quota.evil) {
    evilDeck.push('morgana');
  }
  if (settings.useSpecialRoles && settings.includeMordred && evilDeck.length < quota.evil) {
    evilDeck.push('mordred');
  }
  if (settings.useSpecialRoles && settings.includeOberon && evilDeck.length < quota.evil) {
    evilDeck.push('oberon');
  }
  while (evilDeck.length < quota.evil) {
    evilDeck.push('esbirro');
  }

  const fullDeck = shuffle([...goodDeck, ...evilDeck]);
  const paladinCards = shuffle(ASSETS.cards.paladins);
  const esbirroCards = shuffle(ASSETS.cards.esbirros);
  let paladinIdx = 0;
  let esbirroIdx = 0;

  room.players.forEach((p, idx) => {
    const role = fullDeck[idx];
    const meta = ROLE_META[role];
    p.role = role;
    p.loyalty = meta.loyalty;
    p.loyaltyCard =
      meta.loyalty === 'ARTHUR' ? ASSETS.cards.loyaltyArthur : ASSETS.cards.loyaltyMordred;

    if (role === 'paladin') {
      p.roleCard = paladinCards[paladinIdx % paladinCards.length];
      paladinIdx++;
    } else if (role === 'esbirro') {
      p.roleCard = esbirroCards[esbirroIdx % esbirroCards.length];
      esbirroIdx++;
    } else {
      p.roleCard = ASSETS.cards[role];
    }

    p.roleConfirmed = false;
    p.currentVote = undefined;
    p.currentQuestCard = undefined;
    p.hasUsedLady = false;

    if (role === 'oberon') {
      p.strategicTip =
        STRATEGIC_TIPS_OBERON[crypto.randomInt(0, STRATEGIC_TIPS_OBERON.length)];
    } else {
      p.strategicTip =
        STRATEGIC_TIPS_GOOD[crypto.randomInt(0, STRATEGIC_TIPS_GOOD.length)];
    }
  });

  room.leaderIndex = 0;
  room.completedQuestsCount = 0;
  room.voteTrack = 1;
  room.consecutiveRejections = 0;
  room.proposedTeamIds = [];
  room.voteReveals = [];
  room.voteApproved = null;
  room.voteRevealEndsAt = null;
  room.questRevealedCards = [];
  room.questRevealStep = 0;
  room.questOutcome = null;
  room.assassinatedPlayerId = null;
  room.winner = null;
  room.winReason = null;
  room.history = [];
  room.rematchPromptActive = false;
  room.quests = buildInitialQuests(n, settings.twoFailsRule);

  // Official Lady of the Lake rule: player to the right of the initial leader (last in turn order)
  if (settings.ladyOfLake) {
    const initialHolder = room.players[n - 1];
    room.ladyOfLake = {
      holderId: initialHolder.id,
      usesCount: 0,
      step: 'choose_target',
    };
  } else {
    room.ladyOfLake = null;
  }

  room.phase = 'ROLE_REVEAL';
  room.updatedAt = Date.now();
  return { ok: true };
}

export function confirmPlayerRole(room: InternalRoom, playerId: string): boolean {
  if (room.phase !== 'ROLE_REVEAL') return false;
  const player = room.players.find((p) => p.id === playerId);
  if (!player) return false;
  player.roleConfirmed = true;
  room.updatedAt = Date.now();

  if (room.players.every((p) => p.roleConfirmed)) {
    beginFirstRound(room);
  }
  return true;
}

export function forceStartFromReveal(room: InternalRoom): boolean {
  if (room.phase !== 'ROLE_REVEAL') return false;
  room.players.forEach((p) => {
    p.roleConfirmed = true;
  });
  beginFirstRound(room);
  return true;
}

function beginFirstRound(room: InternalRoom): void {
  room.phase = 'TEAM_SELECTION';
  room.proposedTeamIds = [];
  if (room.settings.questTargeting) {
    room.activeQuestNumber = null;
  } else {
    room.activeQuestNumber = 1;
    room.quests[0].status = 'active';
  }
  room.updatedAt = Date.now();
}

export function selectActiveQuest(
  room: InternalRoom,
  playerId: string,
  questNumber: number,
): { ok: boolean; error?: string } {
  if (room.phase !== 'TEAM_SELECTION' || !room.settings.questTargeting) {
    return { ok: false, error: 'No se puede cambiar la gesta en este momento.' };
  }
  const leader = room.players[room.leaderIndex];
  if (!leader || leader.id !== playerId) {
    return { ok: false, error: 'Solo el líder actual puede elegir la gesta.' };
  }
  if (!questNumber || questNumber < 1 || questNumber > 5) {
    return { ok: false, error: 'Debes elegir una gesta válida.' };
  }
  const q = room.quests.find((item) => item.questNumber === questNumber);
  if (!q || q.status === 'success' || q.status === 'fail') {
    return { ok: false, error: 'Esa gesta ya fue completada.' };
  }
  if (questNumber === 5) {
    const successes = room.quests.filter((item) => item.status === 'success').length;
    if (successes < 2) {
      return {
        ok: false,
        error: 'La quinta gesta solo puede elegirse después de lograr 2 gestas exitosas.',
      };
    }
  }
  room.quests.forEach((item) => {
    if (item.status === 'active') item.status = 'pending';
  });
  q.status = 'active';
  room.activeQuestNumber = questNumber;
  room.updatedAt = Date.now();
  return { ok: true };
}

export function selectQuestAndTeam(
  room: InternalRoom,
  playerId: string,
  questNumber: number | null,
  teamIds: string[],
): { ok: boolean; error?: string } {
  if (room.phase !== 'TEAM_SELECTION') {
    return { ok: false, error: 'No es momento de proponer equipo.' };
  }
  const leader = room.players[room.leaderIndex];
  if (!leader || leader.id !== playerId) {
    return { ok: false, error: 'Solo el líder actual puede proponer el equipo.' };
  }

  let targetQuestNumber = room.activeQuestNumber;
  if (room.settings.questTargeting) {
    if (!questNumber || questNumber < 1 || questNumber > 5) {
      return { ok: false, error: 'Debes elegir una gesta válida.' };
    }
    const q = room.quests.find((item) => item.questNumber === questNumber);
    if (!q || q.status === 'success' || q.status === 'fail') {
      return { ok: false, error: 'Esa gesta ya fue completada.' };
    }
    if (questNumber === 5) {
      const successes = room.quests.filter((item) => item.status === 'success').length;
      if (successes < 2) {
        return {
          ok: false,
          error: 'La quinta gesta solo puede elegirse después de lograr 2 gestas exitosas.',
        };
      }
    }
    room.quests.forEach((item) => {
      if (item.status === 'active') item.status = 'pending';
    });
    q.status = 'active';
    targetQuestNumber = questNumber;
    room.activeQuestNumber = questNumber;
  }

  if (!targetQuestNumber) {
    return { ok: false, error: 'No hay gesta activa.' };
  }

  const quest = room.quests.find((q) => q.questNumber === targetQuestNumber);
  if (!quest) return { ok: false, error: 'Gesta no encontrada.' };

  const uniqueTeamIds = Array.from(new Set(teamIds)).filter((id) =>
    room.players.some((p) => p.id === id),
  );
  if (uniqueTeamIds.length !== quest.requiredPlayers) {
    return {
      ok: false,
      error: `Esta gesta requiere exactamente ${quest.requiredPlayers} jugadores.`,
    };
  }

  room.proposedTeamIds = uniqueTeamIds;
  room.players.forEach((p) => {
    p.currentVote = undefined;
  });
  room.voteReveals = [];
  room.voteApproved = null;
  room.voteRevealEndsAt = null;
  room.phase = 'TEAM_VOTE';
  room.updatedAt = Date.now();
  return { ok: true };
}

export function castTeamVote(
  room: InternalRoom,
  playerId: string,
  vote: 'approve' | 'reject',
): { ok: boolean; allVoted: boolean; error?: string } {
  if (room.phase !== 'TEAM_VOTE') {
    return { ok: false, allVoted: false, error: 'La votación no está abierta.' };
  }
  const player = room.players.find((p) => p.id === playerId);
  if (!player) {
    return { ok: false, allVoted: false, error: 'Jugador no encontrado.' };
  }
  player.currentVote = vote;
  room.updatedAt = Date.now();

  const allVoted = room.players.every((p) => p.currentVote === 'approve' || p.currentVote === 'reject');
  if (allVoted) {
    room.phase = 'VOTE_SUSPENSE';
    room.updatedAt = Date.now();
  }
  return { ok: true, allVoted };
}

export function revealTeamVotes(room: InternalRoom): boolean {
  if (room.phase !== 'VOTE_SUSPENSE') return false;

  const reveals = room.players.map((p) => ({
    playerId: p.id,
    playerName: p.name,
    vote: p.currentVote ?? 'reject',
  }));
  const approveCount = reveals.filter((v) => v.vote === 'approve').length;
  const approved = approveCount > room.players.length / 2;

  room.voteReveals = reveals;
  room.voteApproved = approved;
  room.voteRevealEndsAt = Date.now() + 7000;
  room.phase = 'VOTE_REVEAL';

  const leader = room.players[room.leaderIndex];
  const questNum = room.activeQuestNumber ?? 1;
  const teamPlayers = room.proposedTeamIds
    .map((id) => room.players.find((p) => p.id === id))
    .filter((p): p is InternalPlayer => !!p);

  room.history.push({
    id: crypto.randomUUID(),
    roundIndex: room.history.length + 1,
    questNumber: questNum,
    leaderId: leader.id,
    leaderName: leader.name,
    teamIds: [...room.proposedTeamIds],
    teamNames: teamPlayers.map((p) => p.name),
    votes: reveals,
    approved,
  });

  room.updatedAt = Date.now();
  return true;
}

export function finalizeVoteReveal(room: InternalRoom): boolean {
  if (room.phase !== 'VOTE_REVEAL') return false;

  room.voteRevealEndsAt = null;

  if (room.voteApproved) {
    room.consecutiveRejections = 0;
    room.voteTrack = 1;
    room.players.forEach((p) => {
      p.currentQuestCard = undefined;
    });
    room.questRevealedCards = [];
    room.questRevealStep = 0;
    room.questOutcome = null;
    room.phase = 'QUEST_EXECUTION';
    room.updatedAt = Date.now();
    return true;
  }

  // Rejected or tied
  room.consecutiveRejections += 1;
  if (room.consecutiveRejections >= 5) {
    room.voteTrack = 5;
    room.winner = 'MORDRED';
    room.winReason = 'EVIL_FIVE_REJECTIONS';
    room.phase = 'GAME_OVER';
    room.updatedAt = Date.now();
    return true;
  }

  room.voteTrack = room.consecutiveRejections + 1;
  room.leaderIndex = (room.leaderIndex + 1) % room.players.length;
  room.proposedTeamIds = [];
  room.voteReveals = [];
  room.voteApproved = null;
  room.phase = 'TEAM_SELECTION';
  room.updatedAt = Date.now();
  return true;
}

export function submitQuestCard(
  room: InternalRoom,
  playerId: string,
  card: 'success' | 'fail',
): { ok: boolean; allSubmitted: boolean; error?: string } {
  if (room.phase !== 'QUEST_EXECUTION') {
    return { ok: false, allSubmitted: false, error: 'No estamos en fase de ejecución de gesta.' };
  }
  if (!room.proposedTeamIds.includes(playerId)) {
    return { ok: false, allSubmitted: false, error: 'No formas parte del equipo de esta gesta.' };
  }
  const player = room.players.find((p) => p.id === playerId);
  if (!player) {
    return { ok: false, allSubmitted: false, error: 'Jugador no encontrado.' };
  }
  if (player.currentQuestCard) {
    return { ok: false, allSubmitted: false, error: 'Ya enviaste tu carta de gesta.' };
  }

  player.currentQuestCard = card;
  room.updatedAt = Date.now();

  const teamMembers = room.proposedTeamIds
    .map((id) => room.players.find((p) => p.id === id))
    .filter((p): p is InternalPlayer => !!p);
  const allSubmitted = teamMembers.every((p) => p.currentQuestCard === 'success' || p.currentQuestCard === 'fail');

  if (allSubmitted) {
    const cards = shuffle(
      teamMembers.map((p) => p.currentQuestCard ?? 'success'),
    );
    const failCount = cards.filter((c) => c === 'fail').length;
    const successCount = cards.length - failCount;
    const activeQ = room.quests.find((q) => q.questNumber === room.activeQuestNumber);
    const failsRequired = activeQ?.failsRequired ?? 1;
    const outcome: 'success' | 'fail' = failCount >= failsRequired ? 'fail' : 'success';

    room.questRevealedCards = cards;
    room.questRevealStep = 0;
    room.questOutcome = outcome;
    room.phase = 'QUEST_REVEAL';

    if (activeQ) {
      activeQ.successCount = successCount;
      activeQ.failCount = failCount;
      activeQ.revealedCards = cards;
      activeQ.leaderName = room.players[room.leaderIndex]?.name;
      activeQ.teamNames = teamMembers.map((p) => p.name);
    }

    const lastHistory = room.history[room.history.length - 1];
    if (lastHistory) {
      lastHistory.questOutcome = outcome;
      lastHistory.successCount = successCount;
      lastHistory.failCount = failCount;
    }

    room.updatedAt = Date.now();
  }

  return { ok: true, allSubmitted };
}

export function advanceQuestRevealStep(room: InternalRoom): 'stepped' | 'outcome_ready' | 'noop' {
  if (room.phase !== 'QUEST_REVEAL') return 'noop';
  if (room.questRevealStep < room.questRevealedCards.length) {
    room.questRevealStep += 1;
    if (room.questRevealStep === room.questRevealedCards.length) {
      const activeQ = room.quests.find((q) => q.questNumber === room.activeQuestNumber);
      if (activeQ && room.questOutcome) {
        activeQ.status = room.questOutcome;
      }
      room.completedQuestsCount += 1;
      room.updatedAt = Date.now();
      return 'outcome_ready';
    }
    room.updatedAt = Date.now();
    return 'stepped';
  }
  return 'noop';
}

export function finalizeQuestOutcome(room: InternalRoom): boolean {
  if (room.phase !== 'QUEST_REVEAL') return false;

  const successes = room.quests.filter((q) => q.status === 'success').length;
  const fails = room.quests.filter((q) => q.status === 'fail').length;

  if (fails >= 3) {
    room.winner = 'MORDRED';
    room.winReason = 'EVIL_MISSIONS';
    room.phase = 'GAME_OVER';
    room.updatedAt = Date.now();
    return true;
  }

  if (successes >= 3) {
    room.phase = 'ASSASSINATION';
    room.updatedAt = Date.now();
    return true;
  }

  // Lady of the Lake triggers after 2nd, 3rd, and 4th completed quest
  if (
    room.settings.ladyOfLake &&
    room.ladyOfLake &&
    room.ladyOfLake.usesCount < 3 &&
    (room.completedQuestsCount === 2 ||
      room.completedQuestsCount === 3 ||
      room.completedQuestsCount === 4)
  ) {
    room.ladyOfLake.step = 'choose_target';
    room.ladyOfLake.targetId = undefined;
    room.ladyOfLake.passedLoyalty = undefined;
    room.phase = 'LADY_OF_LAKE';
    room.updatedAt = Date.now();
    return true;
  }

  advanceToNextQuestTurn(room);
  return true;
}

function advanceToNextQuestTurn(room: InternalRoom): void {
  room.leaderIndex = (room.leaderIndex + 1) % room.players.length;
  room.proposedTeamIds = [];
  room.voteReveals = [];
  room.voteApproved = null;
  room.questRevealedCards = [];
  room.questRevealStep = 0;
  room.questOutcome = null;

  if (room.settings.questTargeting) {
    room.activeQuestNumber = null;
  } else {
    const nextPending = room.quests.find((q) => q.status === 'pending');
    if (nextPending) {
      nextPending.status = 'active';
      room.activeQuestNumber = nextPending.questNumber;
    }
  }
  room.phase = 'TEAM_SELECTION';
  room.updatedAt = Date.now();
}

export function ladyChooseTarget(
  room: InternalRoom,
  holderId: string,
  targetId: string,
): { ok: boolean; error?: string } {
  if (room.phase !== 'LADY_OF_LAKE' || !room.ladyOfLake) {
    return { ok: false, error: 'La Dama del Lago no está activa.' };
  }
  if (room.ladyOfLake.holderId !== holderId || room.ladyOfLake.step !== 'choose_target') {
    return { ok: false, error: 'No eres el portador actual de la Dama del Lago.' };
  }
  const target = room.players.find((p) => p.id === targetId);
  if (!target || target.id === holderId || target.hasUsedLady) {
    return { ok: false, error: 'Ese jugador no puede ser investigado.' };
  }

  room.ladyOfLake.targetId = targetId;
  room.ladyOfLake.passedLoyalty = target.loyalty ?? 'ARTHUR';
  room.ladyOfLake.step = 'holder_view_result';
  room.updatedAt = Date.now();
  return { ok: true };
}

export function ladyFinishInspection(
  room: InternalRoom,
  holderId: string,
): { ok: boolean; error?: string } {
  if (room.phase !== 'LADY_OF_LAKE' || !room.ladyOfLake) {
    return { ok: false, error: 'La Dama del Lago no está activa.' };
  }
  if (room.ladyOfLake.holderId !== holderId || room.ladyOfLake.step !== 'holder_view_result') {
    return { ok: false, error: 'Solo el portador puede confirmar y continuar.' };
  }
  const currentHolder = room.players.find((p) => p.id === holderId);
  if (currentHolder) {
    currentHolder.hasUsedLady = true;
  }
  if (room.ladyOfLake.targetId) {
    room.ladyOfLake.holderId = room.ladyOfLake.targetId;
  }
  room.ladyOfLake.usesCount += 1;
  room.ladyOfLake.targetId = undefined;
  room.ladyOfLake.passedLoyalty = undefined;
  room.ladyOfLake.step = 'choose_target';

  advanceToNextQuestTurn(room);
  return { ok: true };
}

export function executeAssassination(
  room: InternalRoom,
  assassinId: string,
  targetId: string,
): { ok: boolean; error?: string } {
  if (room.phase !== 'ASSASSINATION') {
    return { ok: false, error: 'No estamos en la fase de asesinato.' };
  }
  const assassin = room.players.find((p) => p.id === assassinId);
  if (!assassin || assassin.role !== 'assassin') {
    return { ok: false, error: 'Solo el Asesino puede ejecutar el tiro final.' };
  }
  const target = room.players.find((p) => p.id === targetId);
  if (!target || target.id === assassin.id) {
    return { ok: false, error: 'Objetivo inválido.' };
  }

  room.assassinatedPlayerId = target.id;
  if (target.role === 'merlin') {
    room.winner = 'MORDRED';
    room.winReason = 'EVIL_ASSASSINATION';
  } else {
    room.winner = 'ARTHUR';
    room.winReason = 'GOOD_MISSIONS';
  }
  room.phase = 'GAME_OVER';
  room.updatedAt = Date.now();
  return { ok: true };
}

export function triggerRematch(room: InternalRoom): { ok: boolean; error?: string } {
  if (room.players.length < 5 || room.players.length > 10) {
    return { ok: false, error: 'Se requieren entre 5 y 10 jugadores para revancha.' };
  }
  // Reshuffle turn order and reassign roles with same players
  const shuffled = shuffle(room.players);
  shuffled.forEach((p, idx) => {
    p.turnOrder = idx + 1;
  });
  room.players = shuffled;
  room.phase = 'CONFIGURING';
  return startGameAssignRoles(room);
}

export function triggerNewGameKeepLobby(room: InternalRoom): void {
  room.phase = 'LOBBY';
  room.leaderIndex = 0;
  room.activeQuestNumber = null;
  room.completedQuestsCount = 0;
  room.voteTrack = 1;
  room.consecutiveRejections = 0;
  room.proposedTeamIds = [];
  room.voteReveals = [];
  room.voteApproved = null;
  room.voteRevealEndsAt = null;
  room.questRevealedCards = [];
  room.questRevealStep = 0;
  room.questOutcome = null;
  room.ladyOfLake = null;
  room.assassinatedPlayerId = null;
  room.winner = null;
  room.winReason = null;
  room.history = [];
  room.rematchPromptActive = true;
  room.players.forEach((p, i) => {
    p.turnOrder = i + 1;
    p.role = undefined;
    p.roleCard = undefined;
    p.loyalty = undefined;
    p.loyaltyCard = undefined;
    p.roleConfirmed = false;
    p.currentVote = undefined;
    p.currentQuestCard = undefined;
    p.hasUsedLady = false;
  });
  room.quests = buildInitialQuests(room.players.length, room.settings.twoFailsRule);
  room.updatedAt = Date.now();
}

export function leaveGamePlayer(room: InternalRoom, playerId: string): boolean {
  const idx = room.players.findIndex((p) => p.id === playerId);
  if (idx === -1) return false;
  if (room.phase === 'LOBBY') {
    return removeLobbyPlayer(room, playerId);
  }
  return false;
}

export function getPublicRoomState(room: InternalRoom): PublicRoomState {
  const revealRoles = room.phase === 'GAME_OVER';
  const publicPlayers: PublicPlayer[] = room.players.map((p) => ({
    id: p.id,
    name: p.name,
    turnOrder: p.turnOrder,
    connected: p.connected,
    isHost: p.isHost,
    roleConfirmed: p.roleConfirmed,
    hasVoted: p.currentVote === 'approve' || p.currentVote === 'reject',
    hasSubmittedQuest: p.currentQuestCard === 'success' || p.currentQuestCard === 'fail',
    hasUsedLady: p.hasUsedLady,
    ...(revealRoles && p.role
      ? {
          role: p.role,
          roleLabel: ROLE_META[p.role].label,
          roleCard: p.roleCard,
          loyalty: p.loyalty,
        }
      : {}),
  }));

  return {
    roomCode: room.roomCode,
    password: room.password,
    phase: room.phase,
    settings: room.settings,
    players: publicPlayers,
    leaderIndex: room.leaderIndex,
    activeQuestNumber: room.activeQuestNumber,
    completedQuestsCount: room.completedQuestsCount,
    voteTrack: room.voteTrack,
    consecutiveRejections: room.consecutiveRejections,
    proposedTeamIds: room.proposedTeamIds,
    voteReveals: room.voteReveals,
    voteApproved: room.voteApproved,
    voteRevealEndsAt: room.voteRevealEndsAt,
    questRevealedCards:
      room.phase === 'QUEST_REVEAL' || room.phase === 'GAME_OVER'
        ? room.questRevealedCards.slice(0, room.questRevealStep)
        : [],
    questRevealStep: room.questRevealStep,
    questOutcome:
      room.phase === 'QUEST_REVEAL' &&
      room.questRevealStep >= room.questRevealedCards.length
        ? room.questOutcome
        : null,
    quests: room.quests,
    ladyOfLake: room.ladyOfLake,
    assassinatedPlayerId: room.assassinatedPlayerId,
    winner: room.winner,
    winReason: room.winReason,
    history: room.history,
    rematchPromptActive: room.rematchPromptActive,
    updatedAt: room.updatedAt,
  };
}

export function getPrivateKnowledge(
  room: InternalRoom,
  playerId: string,
): PrivatePlayerKnowledge | null {
  const player = room.players.find((p) => p.id === playerId);
  if (!player || !player.role || !player.loyalty || !player.roleCard || !player.loyaltyCard) {
    return null;
  }

  const role = player.role;
  const meta = ROLE_META[role];
  const knownEvilNames: string[] = [];
  const merlinCandidates: string[] = [];
  const notes: string[] = [];

  const hasMordred = room.players.some((p) => p.role === 'mordred');
  const hasOberon = room.players.some((p) => p.role === 'oberon');

  if (role === 'merlin') {
    room.players.forEach((other) => {
      if (other.id !== player.id && other.loyalty === 'MORDRED' && other.role !== 'mordred') {
        knownEvilNames.push(other.name);
      }
    });
    if (hasMordred) {
      notes.push('Mordred está en la partida y permanece oculto ante tu visión.');
    }
  } else if (role === 'percival') {
    const candidates = room.players.filter(
      (other) => other.role === 'merlin' || other.role === 'morgana',
    );
    // Deterministic stable shuffle per room+player so it never leaks order on reconnect
    const sorted = [...candidates].sort((a, b) => a.name.localeCompare(b.name));
    sorted.forEach((c) => merlinCandidates.push(c.name));
    if (candidates.length > 1) {
      notes.push('Uno de ellos es Merlín y el otro es Morgana haciéndose pasar por él.');
    }
  } else if (player.loyalty === 'MORDRED' && role !== 'oberon') {
    room.players.forEach((other) => {
      if (other.id !== player.id && other.loyalty === 'MORDRED' && other.role !== 'oberon') {
        knownEvilNames.push(other.name);
      }
    });
    if (hasOberon) {
      notes.push('Oberón juega para el Mal en esta partida, pero no se conocen entre sí.');
    }
  }

  return {
    playerId: player.id,
    role,
    roleLabel: meta.label,
    roleDescription: meta.description,
    roleCard: player.roleCard,
    loyalty: player.loyalty,
    loyaltyLabel: player.loyalty === 'ARTHUR' ? 'Paladín de Arturo' : 'Esbirro de Mordred',
    loyaltyCard: player.loyaltyCard,
    knownEvilNames,
    merlinCandidates,
    notes,
    strategicTip: player.strategicTip ?? STRATEGIC_TIPS_GOOD[0],
  };
}
