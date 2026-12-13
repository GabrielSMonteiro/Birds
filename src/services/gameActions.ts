import {
  getCachedAccessToken,
  getSupabaseClient,
  isSupabaseConfigured,
  supabaseAnonKey,
  supabaseUrl,
} from '../lib/supabase';
import { isBotPlayer } from '../utils/bots';
import {
  customIdToNumericId,
  getRoomDeckMode,
  mergeUsedQuestionIds,
  pickQuestionForDeck,
  saveSeenQuestionIds,
} from '../utils/customQuestions';
import { getActiveQuestionPacks } from '../data/questions';
import { getSecretHatQueue, popNextSecretHatQuestion } from '../utils/secretHat';
import {
  getLastPickedPlaceholderPlayerId,
  hasPlayerPlaceholder,
  resolveQuestionPlaceholders,
  saveLastPickedPlaceholderPlayerId,
} from '../utils/questionTemplates';
import { pickForbiddenWordForQuestion } from '../utils/forbiddenWords';
import {
  drawNextImpostorPair,
  getRoomImpostorModeEnabled,
  type ImpostorQuestionPair,
} from '../utils/chaosEngine';
import type { ImpostorOutcomeForScoring } from '../utils/chaosEngine';
import {
  autoGroupAnswers,
  calculateRoundScores,
  isValidAnswer,
  TIMEOUT_GROUP_ID,
  type RoundScoreSummary,
} from '../utils/grouping';
import type { Answer, Player, Room, Round, RoundModifier } from '../types/game';

const SPECIAL_MODIFIERS: Exclude<RoundModifier, 'normal'>[] = [
  'golden_nest',
  'fast_wind',
  'double_flock',
  'forbidden_word',
];

const FALLBACK_SPECIAL_MODIFIERS: Exclude<RoundModifier, 'normal' | 'forbidden_word'>[] = [
  'golden_nest',
  'fast_wind',
  'double_flock',
];

const pendingImpostorPairByRound = new Map<string, ImpostorQuestionPair>();

export function getPendingImpostorPairForRound(
  roomId: string,
  roundNumber: number
): ImpostorQuestionPair | null {
  return pendingImpostorPairByRound.get(`${roomId}:${roundNumber}`) ?? null;
}

const SPECIAL_TRACKER_PREFIX = 'segue_o_bando_special_tracker_';

interface SpecialTrackerState {
  lastModifier: RoundModifier;
  normalStreak: number;
}

function getSpecialTracker(roomId: string): SpecialTrackerState {
  try {
    const raw = sessionStorage.getItem(`${SPECIAL_TRACKER_PREFIX}${roomId}`);
    if (!raw) return { lastModifier: 'normal', normalStreak: 0 };
    const parsed = JSON.parse(raw) as Partial<SpecialTrackerState>;
    return {
      lastModifier: parsed.lastModifier ?? 'normal',
      normalStreak: typeof parsed.normalStreak === 'number' ? parsed.normalStreak : 0,
    };
  } catch {
    return { lastModifier: 'normal', normalStreak: 0 };
  }
}

function saveSpecialTracker(roomId: string, state: SpecialTrackerState): void {
  try {
    sessionStorage.setItem(`${SPECIAL_TRACKER_PREFIX}${roomId}`, JSON.stringify(state));
  } catch {
    // ignore
  }
}

/**
 * Sorteia o modificador da próxima rodada:
 * - Nunca na Rodada 1, nunca em Morte Súbita, nunca quando desabilitado e nunca 2 especiais seguidas
 * - A partir da Rodada 2: ~30% de chance ou garantido após 3 rodadas normais seguidas
 */
export function pickNextRoundModifier(params: {
  nextRoundNumber: number;
  specialRoundsEnabled: boolean;
  isSuddenDeath?: boolean;
  lastModifier: RoundModifier;
  normalStreak: number;
  rng?: () => number;
}): { modifier: RoundModifier; nextNormalStreak: number } {
  const {
    nextRoundNumber,
    specialRoundsEnabled,
    isSuddenDeath = false,
    lastModifier,
    normalStreak,
    rng = Math.random,
  } = params;

  if (
    !specialRoundsEnabled ||
    isSuddenDeath ||
    nextRoundNumber <= 1 ||
    lastModifier !== 'normal'
  ) {
    return {
      modifier: 'normal',
      nextNormalStreak: lastModifier !== 'normal' ? 1 : normalStreak + 1,
    };
  }

  const shouldTrigger = normalStreak >= 3 || rng() < 0.3;
  if (!shouldTrigger) {
    return {
      modifier: 'normal',
      nextNormalStreak: normalStreak + 1,
    };
  }

  const idx = Math.min(
    SPECIAL_MODIFIERS.length - 1,
    Math.floor(rng() * SPECIAL_MODIFIERS.length)
  );
  return {
    modifier: SPECIAL_MODIFIERS[idx],
    nextNormalStreak: 0,
  };
}

function getRememberedPool(roomId: string): number | null {
  try {
    const raw = localStorage.getItem(`segue_o_bando_pool_${roomId}`);
    if (!raw) return null;
    const parsed = Number(raw);
    return Number.isFinite(parsed) && parsed > 0 ? parsed : null;
  } catch {
    return null;
  }
}

function saveRememberedPool(roomId: string, pool: number): void {
  try {
    if (Number.isFinite(pool) && pool > 0) {
      localStorage.setItem(`segue_o_bando_pool_${roomId}`, String(pool));
    }
  } catch {
    // ignore storage errors
  }
}

/**
 * Inicia (ou reinicia em revanche) a partida:
 * 1) Limpa rodadas antigas da sala (cascade limpa answers) para evitar colisão e manter estatísticas limpas
 * 2) Garante estoque inicial válido de pássaros no modo POOL
 * 3) Zera birds_count de todos os jogadores da sala
 * 4) Inicia a Rodada 1 via startNextRound mantendo used_question_ids para não repetir perguntas na mesma noite
 */
export async function startGame(
  room: Room,
  players: Player[]
): Promise<{ round: Round; room: Room }> {
  const supabase = getSupabaseClient();

  let initialPool = room.birds_pool;
  if (room.mode === 'POOL') {
    if (Number.isFinite(room.birds_pool) && room.birds_pool > 0) {
      initialPool = room.birds_pool;
      saveRememberedPool(room.id, initialPool);
    } else {
      initialPool = getRememberedPool(room.id) ?? Math.max(30, players.length * 6);
    }
  }

  // Remove rodadas antigas (on delete cascade limpa answers automaticamente)
  const { error: cleanRoundsError } = await supabase
    .from('rounds')
    .delete()
    .eq('room_id', room.id);

  if (cleanRoundsError) {
    throw new Error(`Erro ao limpar rodadas anteriores: ${cleanRoundsError.message}`);
  }

  const { error: resetPlayersError } = await supabase
    .from('players')
    .update({ birds_count: 0, all_in_used: false })
    .eq('room_id', room.id);

  if (resetPlayersError) {
    throw new Error(`Erro ao zerar placar dos jogadores: ${resetPlayersError.message}`);
  }

  saveSpecialTracker(room.id, { lastModifier: 'normal', normalStreak: 0 });

  return startNextRound(
    {
      ...room,
      birds_pool: initialPool,
      current_round: 0,
    },
    { players }
  );
}

/**
 * Sorteia a próxima pergunta (intercalando a Cartola Secreta quando houver),
 * resolve placeholders `{JOGADOR}`, define modificador de rodada especial e avança a sala para ANSWERING.
 * Ordem crítica: primeiro INSERT em rounds, e somente após sucesso UPDATE em rooms.
 */
export async function startNextRound(
  room: Room,
  options?: { isSuddenDeath?: boolean; players?: Player[] }
): Promise<{ round: Round; room: Room }> {
  const supabase = getSupabaseClient();

  const nextRoundNumber = (room.current_round ?? 0) + 1;
  const isSuddenDeath = Boolean(options?.isSuddenDeath);

  // 1) Verifica Cartola Secreta e modo opcional Ave Impostora
  const secretQueue = getSecretHatQueue(room.code);
  const shouldUseSecretHat =
    !isSuddenDeath &&
    secretQueue.length > 0 &&
    (nextRoundNumber === 1 || nextRoundNumber % 2 === 1);

  const shouldUseImpostorPair =
    !isSuddenDeath &&
    !shouldUseSecretHat &&
    getRoomImpostorModeEnabled(room.code) &&
    (options?.players?.length ?? 0) >= 3;

  let questionId: number;
  let questionText: string;
  let questionCategory: string;
  let authorName: string | null = null;
  let nextUsedIds = room.used_question_ids ?? [];

  pendingImpostorPairByRound.delete(`${room.id}:${nextRoundNumber}`);

  if (shouldUseSecretHat) {
    const secret = popNextSecretHatQuestion(room.code);
    if (secret) {
      questionId = customIdToNumericId(secret.id);
      questionText = secret.text;
      questionCategory = 'Cartola Secreta';
      authorName = secret.authorName;
    } else {
      const deckMode = getRoomDeckMode(room.code);
      const mergedUsedIds = mergeUsedQuestionIds(room.used_question_ids ?? []);
      const picked = pickQuestionForDeck({
        mode: deckMode,
        usedIds: mergedUsedIds,
        activePacks: getActiveQuestionPacks(),
        roundNumber: nextRoundNumber,
      });
      questionId = picked.question.id;
      questionText = picked.question.texto;
      questionCategory = picked.question.categoria;
      nextUsedIds = picked.nextUsedIds;
      saveSeenQuestionIds(nextUsedIds);
    }
  } else if (shouldUseImpostorPair) {
    const pair = drawNextImpostorPair();
    questionId = 90000 + pair.id;
    questionText = pair.majorityText;
    questionCategory = pair.category;
    pendingImpostorPairByRound.set(`${room.id}:${nextRoundNumber}`, pair);
  } else {
    const deckMode = getRoomDeckMode(room.code);
    const mergedUsedIds = mergeUsedQuestionIds(room.used_question_ids ?? []);
    const picked = pickQuestionForDeck({
      mode: deckMode,
      usedIds: mergedUsedIds,
      activePacks: getActiveQuestionPacks(),
      roundNumber: nextRoundNumber,
    });
    questionId = picked.question.id;
    questionText = picked.question.texto;
    questionCategory = picked.question.categoria;
    nextUsedIds = picked.nextUsedIds;
    saveSeenQuestionIds(nextUsedIds);
  }

  // 1.5) Resolve marcador dinâmico `{JOGADOR}` com um participante real da sala
  if (hasPlayerPlaceholder(questionText)) {
    let roomPlayers: Pick<Player, 'id' | 'name'>[] = options?.players ?? [];
    if (roomPlayers.length === 0) {
      const { data: fetchedPlayers } = await supabase
        .from('players')
        .select('id, name')
        .eq('room_id', room.id);
      roomPlayers = (fetchedPlayers ?? []) as Pick<Player, 'id' | 'name'>[];
    }
    const lastPickedId = getLastPickedPlaceholderPlayerId(room.id);
    const resolved = resolveQuestionPlaceholders(questionText, roomPlayers, {
      lastPickedId,
    });
    questionText = resolved.text;
    saveLastPickedPlaceholderPlayerId(room.id, resolved.pickedPlayerId);
  }

  // 2) Sorteia modificador de Rodada Especial (e palavra proibida quando Bico Calado)
  const tracker = getSpecialTracker(room.id);
  const pickedMod = pickNextRoundModifier({
    nextRoundNumber,
    specialRoundsEnabled: room.special_rounds_enabled !== false,
    isSuddenDeath,
    lastModifier: tracker.lastModifier,
    normalStreak: tracker.normalStreak,
  });

  let modifier: RoundModifier = pickedMod.modifier;
  let forbiddenWord: string | null = null;

  if (modifier === 'forbidden_word') {
    const candidate = pickForbiddenWordForQuestion(questionText);
    if (candidate) {
      forbiddenWord = candidate;
    } else {
      // Fallback para outro modificador se a pergunta não tiver palavra óbvia curada
      modifier =
        FALLBACK_SPECIAL_MODIFIERS[
          Math.floor(Math.random() * FALLBACK_SPECIAL_MODIFIERS.length)
        ];
    }
  }

  saveSpecialTracker(room.id, {
    lastModifier: modifier,
    normalStreak: pickedMod.nextNormalStreak,
  });

  const baseTimer = room.timer_seconds > 0 ? room.timer_seconds : 45;
  const timerSeconds = modifier === 'fast_wind' ? 12 : baseTimer;
  const endsAt = new Date(Date.now() + timerSeconds * 1000).toISOString();

  const { data: insertedRound, error: roundError } = await supabase
    .from('rounds')
    .insert({
      room_id: room.id,
      round_number: nextRoundNumber,
      question_id: questionId,
      question_text: questionText,
      question_category: questionCategory,
      modifier,
      forbidden_word: forbiddenWord,
      author_name: authorName,
      ends_at: endsAt,
      majority_group_ids: [],
    })
    .select('*')
    .single();

  if (roundError || !insertedRound) {
    throw new Error(`Erro ao criar rodada: ${roundError?.message ?? 'resposta vazia'}`);
  }

  const { data: updatedRoom, error: roomError } = await supabase
    .from('rooms')
    .update({
      status: 'ANSWERING',
      current_round: nextRoundNumber,
      used_question_ids: nextUsedIds,
      birds_pool: room.birds_pool,
    })
    .eq('id', room.id)
    .select('*')
    .single();

  if (roomError || !updatedRoom) {
    throw new Error(`Erro ao atualizar sala para nova rodada: ${roomError?.message ?? 'resposta vazia'}`);
  }

  return {
    round: insertedRound as Round,
    room: updatedRoom as Room,
  };
}

/**
 * Permite ao Host trocar a carta da rodada atual antes de alguém responder,
 * sorteando uma nova pergunta do baralho ativo e reiniciando o cronômetro.
 */
export async function swapRoundQuestion(
  room: Room,
  currentRound: Round,
  players: Player[] = []
): Promise<{ round: Round; room: Room }> {
  const supabase = getSupabaseClient();

  const deckMode = getRoomDeckMode(room.code);
  const usedIds = mergeUsedQuestionIds([
    ...(room.used_question_ids ?? []),
    currentRound.question_id,
  ]);
  const picked = pickQuestionForDeck({
    mode: deckMode,
    usedIds,
    activePacks: getActiveQuestionPacks(),
    roundNumber: currentRound.round_number,
  });
  saveSeenQuestionIds(picked.nextUsedIds);

  let questionText = picked.question.texto;
  if (hasPlayerPlaceholder(questionText)) {
    let roomPlayers: Pick<Player, 'id' | 'name'>[] = players;
    if (roomPlayers.length === 0) {
      const { data: fetchedPlayers } = await supabase
        .from('players')
        .select('id, name')
        .eq('room_id', room.id);
      roomPlayers = (fetchedPlayers ?? []) as Pick<Player, 'id' | 'name'>[];
    }
    const lastPickedId = getLastPickedPlaceholderPlayerId(room.id);
    const resolved = resolveQuestionPlaceholders(questionText, roomPlayers, {
      lastPickedId,
    });
    questionText = resolved.text;
    saveLastPickedPlaceholderPlayerId(room.id, resolved.pickedPlayerId);
  }

  let modifier: RoundModifier = currentRound.modifier ?? 'normal';
  let forbiddenWord: string | null = null;
  if (modifier === 'forbidden_word') {
    const candidate = pickForbiddenWordForQuestion(questionText);
    if (candidate) {
      forbiddenWord = candidate;
    } else {
      modifier = 'normal';
    }
  }

  const baseTimer = room.timer_seconds > 0 ? room.timer_seconds : 45;
  const timerSeconds = modifier === 'fast_wind' ? 12 : baseTimer;
  const endsAt = new Date(Date.now() + timerSeconds * 1000).toISOString();

  const { data: updatedRound, error: roundError } = await supabase
    .from('rounds')
    .update({
      question_id: picked.question.id,
      question_text: questionText,
      question_category: picked.question.categoria,
      modifier,
      forbidden_word: forbiddenWord,
      author_name: null,
      ends_at: endsAt,
    })
    .eq('id', currentRound.id)
    .select('*')
    .single();

  if (roundError || !updatedRound) {
    throw new Error(`Erro ao trocar a carta: ${roundError?.message ?? 'resposta vazia'}`);
  }

  const { data: updatedRoom, error: roomError } = await supabase
    .from('rooms')
    .update({ used_question_ids: picked.nextUsedIds })
    .eq('id', room.id)
    .select('*')
    .single();

  if (roomError || !updatedRoom) {
    throw new Error(`Erro ao atualizar baralho da sala: ${roomError?.message ?? 'resposta vazia'}`);
  }

  return {
    round: updatedRound as Round,
    room: updatedRoom as Room,
  };
}

/**
 * Envia (ou atualiza) a resposta secreta do jogador para a rodada atual.
 * Quando `isAllIn` é true, grava `answers.is_all_in = true` e consome `players.all_in_used = true`.
 */
export async function submitAnswer(
  roundId: string,
  playerId: string,
  rawText: string,
  isAllIn = false
): Promise<Answer> {
  const supabase = getSupabaseClient();

  const sanitized = rawText.trim().slice(0, 40);
  if (!sanitized) {
    throw new Error('Digite uma resposta antes de travar na mesa.');
  }

  const provisionalGroupId = sanitized.toLowerCase();

  const { data, error } = await supabase
    .from('answers')
    .upsert(
      {
        round_id: roundId,
        player_id: playerId,
        raw_text: sanitized,
        group_id: provisionalGroupId,
        birds_received: 0,
        is_all_in: isAllIn,
        submitted_at: new Date().toISOString(),
      },
      { onConflict: 'round_id,player_id' }
    )
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(`Erro ao salvar resposta: ${error?.message ?? 'resposta vazia'}`);
  }

  if (isAllIn) {
    const { error: allInErr } = await supabase
      .from('players')
      .update({ all_in_used: true })
      .eq('id', playerId);
    if (allInErr) {
      console.error('Erro ao marcar all_in_used:', allInErr);
    }
  }

  return data as Answer;
}

/**
 * Busca as respostas da rodada, aplica pré-agrupamento automático (Levenshtein + normalização)
 * e só então muda `rooms.status` para `'GROUPING'` de forma idempotente.
 */
export async function advanceToGrouping(roomId: string, roundId: string): Promise<void> {
  const supabase = getSupabaseClient();

  const { data: roomCheck, error: checkError } = await supabase
    .from('rooms')
    .select('status')
    .eq('id', roomId)
    .maybeSingle();

  if (checkError) {
    throw new Error(`Erro ao verificar sala: ${checkError.message}`);
  }
  if (!roomCheck || roomCheck.status !== 'ANSWERING') {
    return;
  }

  const { data: answersData, error: answersError } = await supabase
    .from('answers')
    .select('*')
    .eq('round_id', roundId);

  if (answersError) {
    throw new Error(`Erro ao buscar respostas para agrupamento: ${answersError.message}`);
  }

  const roundAnswers = (answersData ?? []) as Answer[];
  const groupMap = autoGroupAnswers(roundAnswers);

  const updates = Object.entries(groupMap).map(([answerId, groupId]) =>
    supabase.from('answers').update({ group_id: groupId }).eq('id', answerId)
  );

  if (updates.length > 0) {
    const results = await Promise.all(updates);
    const failed = results.find((r) => r.error);
    if (failed?.error) {
      throw new Error(`Erro ao salvar pré-agrupamento: ${failed.error.message}`);
    }
  }

  const { error: statusError } = await supabase
    .from('rooms')
    .update({ status: 'GROUPING' })
    .eq('id', roomId)
    .eq('status', 'ANSWERING');

  if (statusError) {
    throw new Error(`Erro ao avançar para Mesa de Julgamento: ${statusError.message}`);
  }
}

/**
 * Funde todas as respostas de `sourceGroupId` para `targetGroupId` dentro de uma rodada.
 */
export async function mergeAnswerGroups(
  roundId: string,
  sourceGroupId: string,
  targetGroupId: string
): Promise<void> {
  if (!sourceGroupId || !targetGroupId || sourceGroupId === targetGroupId) return;
  const supabase = getSupabaseClient();

  const { error } = await supabase
    .from('answers')
    .update({ group_id: targetGroupId })
    .eq('round_id', roundId)
    .eq('group_id', sourceGroupId);

  if (error) {
    throw new Error(`Erro ao juntar galhos: ${error.message}`);
  }
}

/**
 * Separa uma resposta específica para um novo grupo exclusivo.
 */
export async function splitAnswerFromGroup(answerId: string): Promise<string> {
  const supabase = getSupabaseClient();

  const suffix =
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  const newGroupId = `grp_${suffix}`;

  const { error } = await supabase
    .from('answers')
    .update({ group_id: newGroupId })
    .eq('id', answerId);

  if (error) {
    throw new Error(`Erro ao separar resposta: ${error.message}`);
  }

  return newGroupId;
}

/**
 * Reexecuta o pré-agrupamento automático em todas as respostas válidas da rodada.
 */
export async function reapplyAutoGrouping(
  roundId: string,
  answers: Answer[]
): Promise<Record<string, string>> {
  const supabase = getSupabaseClient();
  const groupMap = autoGroupAnswers(answers);

  const updates = Object.entries(groupMap).map(([answerId, groupId]) =>
    supabase
      .from('answers')
      .update({ group_id: groupId })
      .eq('id', answerId)
      .eq('round_id', roundId)
  );

  if (updates.length > 0) {
    const results = await Promise.all(updates);
    const failed = results.find((r) => r.error);
    if (failed?.error) {
      throw new Error(`Erro ao reagrupar automaticamente: ${failed.error.message}`);
    }
  }

  return groupMap;
}

/**
 * Confirma os galhos da Mesa de Julgamento, calcula a pontuação exata (0 / +1 / +2),
 * registra timeouts, atualiza placares/ninho e avança a sala para BIRDS_FLYING de forma idempotente.
 */
export async function confirmGroupingAndScore(
  room: Room,
  round: Round,
  players: Player[],
  answers: Answer[],
  impostorOutcome?: ImpostorOutcomeForScoring | null
): Promise<{
  scoreSummary: RoundScoreSummary;
  nextBirdsPool: number;
  applied: boolean;
}> {
  const supabase = getSupabaseClient();

  // Trava idempotente: só pontua se a sala ainda estiver em GROUPING no banco
  const { data: freshRoom, error: roomCheckErr } = await supabase
    .from('rooms')
    .select('status, birds_pool, mode')
    .eq('id', room.id)
    .maybeSingle();

  if (roomCheckErr) {
    throw new Error(`Erro ao validar estado da sala: ${roomCheckErr.message}`);
  }

  const roundModifier: RoundModifier = round.modifier ?? 'normal';

  if (!freshRoom || freshRoom.status !== 'GROUPING') {
    const fallback = calculateRoundScores(players, answers, roundModifier, impostorOutcome);
    return {
      scoreSummary: fallback,
      nextBirdsPool: freshRoom?.birds_pool ?? room.birds_pool,
      applied: false,
    };
  }

  // Busca respostas mais recentes do banco para pontuar exatamente o estado final dos galhos
  const { data: latestAnswersData, error: latestAnsErr } = await supabase
    .from('answers')
    .select('*')
    .eq('round_id', round.id);

  if (latestAnsErr) {
    throw new Error(`Erro ao carregar respostas finais: ${latestAnsErr.message}`);
  }

  const latestAnswers = (latestAnswersData ?? answers) as Answer[];
  const scoreSummary = calculateRoundScores(
    players,
    latestAnswers,
    roundModifier,
    impostorOutcome
  );

  // 1) Persiste respostas de timeout (+2 ou +4 no Bando Dobrado) para histórico completo pós-F5
  const timeoutPayloads = players
    .filter((p) => scoreSummary.scoresByPlayerId[p.id]?.category === 'TIMEOUT')
    .map((p) => ({
      round_id: round.id,
      player_id: p.id,
      raw_text: '',
      group_id: TIMEOUT_GROUP_ID,
      birds_received: scoreSummary.scoresByPlayerId[p.id]?.birdsReceived ?? 2,
      is_all_in: false,
      submitted_at: new Date().toISOString(),
    }));

  if (timeoutPayloads.length > 0) {
    const { error: timeoutErr } = await supabase
      .from('answers')
      .upsert(timeoutPayloads, { onConflict: 'round_id,player_id' });

    if (timeoutErr) {
      throw new Error(`Erro ao registrar tempos esgotados: ${timeoutErr.message}`);
    }
  }

  // 2) Atualiza birds_received (actualDelta, podendo ser negativo) nas respostas válidas
  const validAnswerUpdates = latestAnswers.filter(isValidAnswer).map((ans) => {
    const received = scoreSummary.scoresByPlayerId[ans.player_id]?.birdsReceived ?? 0;
    return supabase
      .from('answers')
      .update({ birds_received: received })
      .eq('id', ans.id);
  });

  if (validAnswerUpdates.length > 0) {
    const ansResults = await Promise.all(validAnswerUpdates);
    const failedAns = ansResults.find((r) => r.error);
    if (failedAns?.error) {
      throw new Error(`Erro ao salvar pontuação das respostas: ${failedAns.error.message}`);
    }
  }

  // 3) Salva majority_group_ids na rodada
  const { error: roundUpdateErr } = await supabase
    .from('rounds')
    .update({ majority_group_ids: scoreSummary.majorityGroupIds })
    .eq('id', round.id);

  if (roundUpdateErr) {
    throw new Error(`Erro ao atualizar grupos vencedores: ${roundUpdateErr.message}`);
  }

  // 4) Atualiza birds_count (soma penalidades > 0 e subtrai devoluções < 0, com clamp em 0)
  const playerUpdates = players
    .map((player) => {
      const score = scoreSummary.scoresByPlayerId[player.id];
      if (!score || score.birdsReceived === 0) return null;
      return supabase
        .from('players')
        .update({ birds_count: score.nextBirdsCount })
        .eq('id', player.id);
    })
    .filter((p): p is NonNullable<typeof p> => p !== null);

  if (playerUpdates.length > 0) {
    const pResults = await Promise.all(playerUpdates);
    const failedPlayer = pResults.find((r) => r.error);
    if (failedPlayer?.error) {
      throw new Error(`Erro ao atualizar placar dos jogadores: ${failedPlayer.error.message}`);
    }
  }

  // 5) Atualiza birds_pool (no modo POOL, devoluções somam pássaros de volta ao Ninho Central)
  const nextBirdsPool =
    freshRoom.mode === 'POOL'
      ? Math.max(0, freshRoom.birds_pool - scoreSummary.totalBirdsAwarded)
      : freshRoom.birds_pool;

  const { error: roomUpdateErr } = await supabase
    .from('rooms')
    .update({
      status: 'BIRDS_FLYING',
      birds_pool: nextBirdsPool,
    })
    .eq('id', room.id)
    .eq('status', 'GROUPING');

  if (roomUpdateErr) {
    throw new Error(`Erro ao iniciar revoada: ${roomUpdateErr.message}`);
  }

  return {
    scoreSummary,
    nextBirdsPool,
    applied: true,
  };
}

export const finalizeRoundScoring = confirmGroupingAndScore;

/**
 * Aplica a queda do poleiro:
 * - Quem caiu desce de verdade uma posição, ficando com 1 pássaro a mais
 *   do que o jogador imediatamente abaixo (`below.birds_count + 1`).
 */
export async function applyPerchTumbleTransfer(
  fallenPlayer: Pick<Player, 'id' | 'birds_count'>,
  belowPlayer: Pick<Player, 'id' | 'birds_count'>
): Promise<{
  fallenBirdsCount: number;
  belowBirdsCount: number;
  transferredFromBelow: boolean;
}> {
  const supabase = getSupabaseClient();

  const { data: freshRows, error: fetchErr } = await supabase
    .from('players')
    .select('id, birds_count')
    .in('id', [fallenPlayer.id, belowPlayer.id]);

  if (fetchErr) {
    throw new Error(`Erro ao ler placar dos poleiros: ${fetchErr.message}`);
  }

  const freshMap = new Map<string, number>();
  (freshRows ?? []).forEach((row: { id: string; birds_count: number }) => {
    freshMap.set(row.id, row.birds_count);
  });

  const currentFallen = freshMap.get(fallenPlayer.id) ?? fallenPlayer.birds_count;
  const currentBelow = freshMap.get(belowPlayer.id) ?? belowPlayer.birds_count;

  // Quem cai desce de posição de verdade: fica com +1 pássaro acima do jogador imediatamente abaixo
  const nextFallen = Math.max(currentFallen + 1, currentBelow + 1);
  const nextBelow = currentBelow;
  const transferredFromBelow = false;

  const { error: errFallen } = await supabase
    .from('players')
    .update({ birds_count: nextFallen })
    .eq('id', fallenPlayer.id);

  if (errFallen) {
    throw new Error(`Erro ao atualizar pássaros após queda: ${errFallen.message}`);
  }

  return {
    fallenBirdsCount: nextFallen,
    belowBirdsCount: nextBelow,
    transferredFromBelow,
  };
}

/**
 * Encerra a partida e abre o Pódio Final de forma idempotente.
 */
export async function finishGame(roomId: string): Promise<void> {
  const supabase = getSupabaseClient();

  const { error } = await supabase
    .from('rooms')
    .update({ status: 'FINISHED' })
    .eq('id', roomId)
    .eq('status', 'BIRDS_FLYING');

  if (error) {
    throw new Error(`Erro ao finalizar partida: ${error.message}`);
  }
}

/**
 * Dispara uma rodada extra de Morte Súbita para desempatar o 1º lugar (sem modificador especial).
 */
export async function startSuddenDeathRound(
  room: Room
): Promise<{ round: Round; room: Room }> {
  return startNextRound(room, { isSuddenDeath: true });
}

/**
 * Busca todas as rodadas e respostas da partida atual para cálculo dos prêmios no Pódio Final.
 */
export async function fetchMatchHistory(
  roomId: string
): Promise<{ rounds: Round[]; answers: Answer[] }> {
  const supabase = getSupabaseClient();

  const { data: roundsData, error: roundsError } = await supabase
    .from('rounds')
    .select('*')
    .eq('room_id', roomId)
    .order('round_number', { ascending: true });

  if (roundsError) {
    throw new Error(`Erro ao buscar histórico de rodadas: ${roundsError.message}`);
  }

  const rounds = (roundsData ?? []) as Round[];
  if (rounds.length === 0) {
    return { rounds: [], answers: [] };
  }

  const roundIds = rounds.map((r) => r.id);
  const { data: answersData, error: answersError } = await supabase
    .from('answers')
    .select('*')
    .in('round_id', roundIds);

  if (answersError) {
    throw new Error(`Erro ao buscar histórico de respostas: ${answersError.message}`);
  }

  return {
    rounds,
    answers: (answersData ?? []) as Answer[],
  };
}

/**
 * Limpa metadados efêmeros de uma sala específica no storage local
 * (preservando apelido, pássaro favorito, Meus Cards e Diário de Voo).
 */
export function clearRoomLocalSession(roomId: string, roomCode?: string): void {
  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.removeItem(`${SPECIAL_TRACKER_PREFIX}${roomId}`);
      sessionStorage.removeItem(`segue_o_bando_last_placeholder_${roomId}`);
      if (roomCode) {
        sessionStorage.removeItem(`segue_o_bando_secret_hat_${roomCode.trim().toUpperCase()}`);
      }
    }
  } catch {
    // ignore storage errors
  }
  try {
    if (typeof localStorage !== 'undefined') {
      localStorage.removeItem(`segue_o_bando_pool_${roomId}`);
      if (roomCode) {
        localStorage.removeItem(`segue_o_bando_room_deck_${roomCode.trim().toUpperCase()}`);
      }
    }
  } catch {
    // ignore storage errors
  }
}

/**
 * Remove o jogador atual da sala:
 * 1) Se ele era o último jogador, apaga a sala inteira (cascade limpa tudo)
 * 2) Se ele era o Host e ainda há jogadores, transfere host_token para o próximo mais antigo (joined_at)
 * 3) Remove o registro do jogador em players (DELETE imediato)
 * 4) Limpa chaves efêmeras daquela sala no storage local
 */
function isMissingRpcError(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  if (error.code === 'PGRST202' || error.code === '42883') return true;
  return /could not find the function|function .* does not exist/i.test(error.message ?? '');
}

export interface RoomCodeLookupResult {
  room: Room;
  playersCount: number;
  takenBirds: string[];
  isMember: boolean;
}

/**
 * Consulta segura de sala por código exato (usa RPC `lookup_room_by_code` sob RLS restritivo
 * com fallback automático para consulta direta antes da migração SQL).
 */
export async function lookupRoomByCode(
  code: string,
  fallbackPlayerToken?: string
): Promise<RoomCodeLookupResult | null> {
  const supabase = getSupabaseClient();
  const normalized = code.trim().toUpperCase();

  if (typeof supabase.rpc === 'function') {
    const { data, error } = await supabase.rpc('lookup_room_by_code', {
      p_code: normalized,
    });

    if (!error) {
      const row = Array.isArray(data) ? data[0] : data;
      if (!row || !row.id) return null;
      const roomPreview: Room = {
        id: row.id,
        code: row.code,
        host_token: '',
        status: row.status,
        mode: row.mode,
        max_players: row.max_players,
        birds_pool: row.birds_pool,
        total_rounds: row.total_rounds,
        current_round: row.current_round,
        timer_seconds: row.timer_seconds,
        special_rounds_enabled: row.special_rounds_enabled,
        used_question_ids: [],
        created_at: row.created_at,
      };
      return {
        room: roomPreview,
        playersCount: typeof row.players_count === 'number' ? row.players_count : 0,
        takenBirds: Array.isArray(row.taken_birds) ? row.taken_birds : [],
        isMember: Boolean(row.is_member),
      };
    }

    if (!isMissingRpcError(error)) {
      throw error;
    }
  }

  // Fallback pré-migração
  const { data: roomData, error: roomErr } = await supabase
    .from('rooms')
    .select('*')
    .eq('code', normalized)
    .maybeSingle();

  if (roomErr) throw roomErr;
  if (!roomData) return null;

  const targetRoom = roomData as Room;
  const { data: playersData, error: playersErr } = await supabase
    .from('players')
    .select('id, player_token, avatar_bird')
    .eq('room_id', targetRoom.id);

  if (playersErr) throw playersErr;
  const list = (playersData ?? []) as { id: string; player_token: string; avatar_bird: string }[];
  return {
    room: targetRoom,
    playersCount: list.length,
    takenBirds: list.map((p) => p.avatar_bird),
    isMember: Boolean(
      fallbackPlayerToken &&
        (targetRoom.host_token === fallbackPlayerToken ||
          list.some((p) => p.player_token === fallbackPlayerToken))
    ),
  };
}

export type JoinRoomRpcResult =
  | { ok: true; player: Player; alreadyIn: boolean }
  | { ok: false; rpcUnavailable?: boolean; code?: string; birdOwner?: string; error: string };

/**
 * Entrada atômica em sala via RPC `join_room_by_code` (valida lotação, ave e pontuação tardia no servidor).
 */
export async function joinRoomByCodeRpc(params: {
  code: string;
  name: string;
  avatarBird: string;
  color: string;
}): Promise<JoinRoomRpcResult> {
  const supabase = getSupabaseClient();
  if (typeof supabase.rpc !== 'function') {
    return { ok: false, rpcUnavailable: true, error: 'RPC indisponível' };
  }

  const { data, error } = await supabase.rpc('join_room_by_code', {
    p_code: params.code.trim().toUpperCase(),
    p_name: params.name,
    p_avatar_bird: params.avatarBird,
    p_color: params.color,
  });

  if (error) {
    if (isMissingRpcError(error)) {
      return { ok: false, rpcUnavailable: true, error: error.message };
    }
    return { ok: false, error: error.message };
  }

  const res = data as {
    ok?: boolean;
    already_in?: boolean;
    player?: Player;
    code?: string;
    bird_owner?: string;
    error?: string;
  } | null;

  if (!res || !res.ok || !res.player) {
    return {
      ok: false,
      code: res?.code,
      birdOwner: res?.bird_owner,
      error: res?.error ?? 'Não foi possível entrar na sala.',
    };
  }

  return {
    ok: true,
    player: res.player,
    alreadyIn: Boolean(res.already_in),
  };
}

export async function leaveRoom(
  room: Room,
  players: Player[],
  currentPlayer: Player
): Promise<void> {
  const supabase = getSupabaseClient();

  try {
    if (typeof supabase.rpc === 'function') {
      const { error: rpcErr } = await supabase.rpc('leave_room_safe', {
        p_room_id: room.id,
      });
      if (!rpcErr) {
        return;
      }
      if (!isMissingRpcError(rpcErr)) {
        throw new Error(`Erro ao sair da sala: ${rpcErr.message}`);
      }
    }

    const { data: latestData } = await supabase
      .from('players')
      .select('*')
      .eq('room_id', room.id)
      .order('joined_at', { ascending: true });

    const latestPlayers = (latestData ?? players) as Player[];
    const remaining = latestPlayers.filter((p) => p.id !== currentPlayer.id);
    const remainingHumans = remaining.filter((p) => !isBotPlayer(p));

    if (remainingHumans.length === 0) {
      const { error } = await supabase.from('rooms').delete().eq('id', room.id);
      if (error) {
        throw new Error(`Erro ao encerrar sala vazia: ${error.message}`);
      }
      return;
    }

    if (room.host_token === currentPlayer.player_token) {
      const nextHost = remainingHumans[0];
      const { error: hostErr } = await supabase
        .from('rooms')
        .update({ host_token: nextHost.player_token })
        .eq('id', room.id);
      if (hostErr) {
        throw new Error(`Erro ao transferir liderança: ${hostErr.message}`);
      }
    }

    const { error: delErr } = await supabase
      .from('players')
      .delete()
      .eq('id', currentPlayer.id);

    if (delErr) {
      throw new Error(`Erro ao sair da sala: ${delErr.message}`);
    }
  } finally {
    clearRoomLocalSession(room.id, room.code);
  }
}

/**
 * Saída síncrona de melhor esforço para `pagehide` (fechar aba / fechar o navegador).
 * Usa `fetch(..., { keepalive: true })` chamando a RPC `leave_room_safe` com o JWT
 * autenticado do jogador — sobrevive ao fechamento da aba/Chrome no Desktop e Mobile.
 */
export function leaveRoomOnUnload(roomId: string, roomCode?: string): boolean {
  clearRoomLocalSession(roomId, roomCode);
  if (!isSupabaseConfigured || !supabaseUrl || !supabaseAnonKey || typeof fetch !== 'function') {
    return false;
  }

  const accessToken = getCachedAccessToken();
  try {
    void fetch(`${supabaseUrl}/rest/v1/rpc/leave_room_safe`, {
      method: 'POST',
      keepalive: true,
      headers: {
        apikey: supabaseAnonKey,
        Authorization: `Bearer ${accessToken ?? supabaseAnonKey}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ p_room_id: roomId }),
    }).catch(() => undefined);
    return true;
  } catch {
    return false;
  }
}

/**
 * Remove um jogador que ficou offline no Presence (fallback para quedas bruscas/crash
 * onde `pagehide` não chegou a disparar). Executado exclusivamente pelo Host da sala.
 */
export async function removeOfflinePlayer(playerId: string): Promise<boolean> {
  try {
    const supabase = getSupabaseClient();
    const { error } = await supabase.from('players').delete().eq('id', playerId);
    return !error;
  } catch {
    return false;
  }
}

/**
 * Permite a um jogador online assumir a liderança da sala caso o Host atual tenha ficado offline.
 */
export async function claimHost(
  roomId: string,
  newHostToken: string
): Promise<{ ok: boolean; error?: string }> {
  try {
    const supabase = getSupabaseClient();

    if (typeof supabase.rpc === 'function') {
      const { data, error: rpcErr } = await supabase.rpc('claim_room_host', {
        p_room_id: roomId,
      });
      if (!rpcErr) {
        const res = data as { ok?: boolean; error?: string } | null;
        if (res && res.ok === false) {
          return { ok: false, error: res.error ?? 'Não foi possível assumir a liderança.' };
        }
        return { ok: true };
      }
      if (!isMissingRpcError(rpcErr)) {
        return { ok: false, error: `Erro ao assumir liderança: ${rpcErr.message}` };
      }
    }

    const { error } = await supabase
      .from('rooms')
      .update({ host_token: newHostToken })
      .eq('id', roomId);

    if (error) {
      return { ok: false, error: `Erro ao assumir liderança: ${error.message}` };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Erro inesperado ao assumir liderança.',
    };
  }
}

/**
 * Retorna a sala para o Lobby reiniciando o contador de rodadas.
 */
export async function returnToLobby(roomId: string): Promise<void> {
  const supabase = getSupabaseClient();

  const { error } = await supabase
    .from('rooms')
    .update({
      status: 'LOBBY',
      current_round: 0,
    })
    .eq('id', roomId);

  if (error) {
    throw new Error(`Erro ao voltar para o Lobby: ${error.message}`);
  }
}

/**
 * Aplica +1 pássaro no líder quando a sala não consegue espantar a Gaivota Ladrã a tempo.
 */
export async function applySeagullPenalty(
  leaderPlayer: Player
): Promise<{ newBirdsCount: number }> {
  const supabase = getSupabaseClient();
  const newBirdsCount = Math.max(0, leaderPlayer.birds_count) + 1;
  const { error } = await supabase
    .from('players')
    .update({ birds_count: newBirdsCount })
    .eq('id', leaderPlayer.id);

  if (error) {
    throw new Error(`Erro ao aplicar travessura da Gaivota Ladrã: ${error.message}`);
  }
  return { newBirdsCount };
}
