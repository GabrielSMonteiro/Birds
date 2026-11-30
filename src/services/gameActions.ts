import { getSupabaseClient } from '../lib/supabase';
import { getRoomDeckMode, pickQuestionForDeck } from '../utils/customQuestions';
import {
  autoGroupAnswers,
  calculateRoundScores,
  isValidAnswer,
  TIMEOUT_GROUP_ID,
  type RoundScoreSummary,
} from '../utils/grouping';
import type { Answer, Player, Room, Round } from '../types/game';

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
    .update({ birds_count: 0 })
    .eq('room_id', room.id);

  if (resetPlayersError) {
    throw new Error(`Erro ao zerar placar dos jogadores: ${resetPlayersError.message}`);
  }

  return startNextRound({
    ...room,
    birds_pool: initialPool,
    current_round: 0,
  });
}

/**
 * Sorteia a próxima pergunta e avança a sala para ANSWERING.
 * Ordem crítica: primeiro INSERT em rounds, e somente após sucesso UPDATE em rooms.
 */
export async function startNextRound(
  room: Room
): Promise<{ round: Round; room: Room }> {
  const supabase = getSupabaseClient();

  const nextRoundNumber = (room.current_round ?? 0) + 1;
  const deckMode = getRoomDeckMode(room.code);
  const { question, nextUsedIds } = pickQuestionForDeck({
    mode: deckMode,
    usedIds: room.used_question_ids ?? [],
    roundNumber: nextRoundNumber,
  });
  const timerSeconds = room.timer_seconds > 0 ? room.timer_seconds : 45;
  const endsAt = new Date(Date.now() + timerSeconds * 1000).toISOString();

  const { data: insertedRound, error: roundError } = await supabase
    .from('rounds')
    .insert({
      room_id: room.id,
      round_number: nextRoundNumber,
      question_id: question.id,
      question_text: question.texto,
      question_category: question.categoria,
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
 * Envia (ou atualiza) a resposta secreta do jogador para a rodada atual.
 */
export async function submitAnswer(
  roundId: string,
  playerId: string,
  rawText: string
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
        submitted_at: new Date().toISOString(),
      },
      { onConflict: 'round_id,player_id' }
    )
    .select('*')
    .single();

  if (error || !data) {
    throw new Error(`Erro ao salvar resposta: ${error?.message ?? 'resposta vazia'}`);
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
  answers: Answer[]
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

  if (!freshRoom || freshRoom.status !== 'GROUPING') {
    const fallback = calculateRoundScores(players, answers);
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
  const scoreSummary = calculateRoundScores(players, latestAnswers);

  const answerByPlayerId = new Map<string, Answer>();
  latestAnswers.forEach((a) => answerByPlayerId.set(a.player_id, a));

  // 1) Persiste respostas de timeout (+2 pássaros) para histórico completo pós-F5
  const timeoutPayloads = players
    .filter((p) => scoreSummary.scoresByPlayerId[p.id]?.category === 'TIMEOUT')
    .map((p) => ({
      round_id: round.id,
      player_id: p.id,
      raw_text: '',
      group_id: TIMEOUT_GROUP_ID,
      birds_received: 2,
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

  // 2) Atualiza birds_received nas respostas válidas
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

  // 4) Soma birds_received no birds_count dos jogadores penalizados
  const playerUpdates = players
    .map((player) => {
      const received = scoreSummary.scoresByPlayerId[player.id]?.birdsReceived ?? 0;
      if (received <= 0) return null;
      return supabase
        .from('players')
        .update({ birds_count: player.birds_count + received })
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

  // 5) Atualiza birds_pool (no modo POOL) e avança status da sala para BIRDS_FLYING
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
 * Dispara uma rodada extra de Morte Súbita para desempatar o 1º lugar.
 */
export async function startSuddenDeathRound(
  room: Room
): Promise<{ round: Round; room: Room }> {
  return startNextRound(room);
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
 * Remove o jogador atual da sala:
 * 1) Se ele era o último jogador, apaga a sala inteira (cascade limpa tudo)
 * 2) Se ele era o Host e ainda há jogadores, transfere host_token para o próximo mais antigo (joined_at)
 * 3) Remove o registro do jogador em players
 */
export async function leaveRoom(
  room: Room,
  players: Player[],
  currentPlayer: Player
): Promise<void> {
  const supabase = getSupabaseClient();

  const { data: latestData } = await supabase
    .from('players')
    .select('*')
    .eq('room_id', room.id)
    .order('joined_at', { ascending: true });

  const latestPlayers = (latestData ?? players) as Player[];
  const remaining = latestPlayers.filter((p) => p.id !== currentPlayer.id);

  if (remaining.length === 0) {
    const { error } = await supabase.from('rooms').delete().eq('id', room.id);
    if (error) {
      throw new Error(`Erro ao encerrar sala vazia: ${error.message}`);
    }
    return;
  }

  if (room.host_token === currentPlayer.player_token) {
    const nextHost = remaining[0];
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
