import { getSupabaseClient } from '../lib/supabase';
import { pickRandomQuestion } from '../utils/questions';
import type { Answer, Player, Room, Round } from '../types/game';

/**
 * Inicia a partida a partir do Lobby:
 * 1) Garante estoque inicial válido de pássaros no modo POOL
 * 2) Zera birds_count de todos os jogadores da sala
 * 3) Inicia a Rodada 1 via startNextRound
 */
export async function startGame(
  room: Room,
  players: Player[]
): Promise<{ round: Round; room: Room }> {
  const supabase = getSupabaseClient();

  const initialPool =
    room.mode === 'POOL'
      ? Number.isFinite(room.birds_pool) && room.birds_pool > 0
        ? room.birds_pool
        : Math.max(30, players.length * 6)
      : room.birds_pool;

  // Zera o placar de pássaros de todos os jogadores da sala
  const { error: resetPlayersError } = await supabase
    .from('players')
    .update({ birds_count: 0 })
    .eq('room_id', room.id);

  if (resetPlayersError) {
    throw new Error(`Erro ao zerar placar dos jogadores: ${resetPlayersError.message}`);
  }

  // Inicia Rodada 1 a partir de current_round = 0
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

  const { question, nextUsedIds } = pickRandomQuestion(room.used_question_ids ?? []);
  const nextRoundNumber = (room.current_round ?? 0) + 1;
  const timerSeconds = room.timer_seconds > 0 ? room.timer_seconds : 45;
  const endsAt = new Date(Date.now() + timerSeconds * 1000).toISOString();

  // 1. Cria a nova rodada no banco primeiro (evita race condition nos clientes)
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

  // 2. Só após o INSERT da rodada ter sucesso, atualiza o estado da sala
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
 * Avança a sala de ANSWERING para GROUPING de forma idempotente.
 */
export async function advanceToGrouping(roomId: string): Promise<void> {
  const supabase = getSupabaseClient();

  const { error } = await supabase
    .from('rooms')
    .update({ status: 'GROUPING' })
    .eq('id', roomId)
    .eq('status', 'ANSWERING');

  if (error) {
    throw new Error(`Erro ao avançar para revelação: ${error.message}`);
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
