import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase } from '../lib/supabase';
import type { Answer, Room, Round } from '../types/game';

interface UseRoundRealtimeReturn {
  currentRound: Round | null;
  answers: Answer[];
  loadingRound: boolean;
  setCurrentRoundOptimistic: React.Dispatch<React.SetStateAction<Round | null>>;
  setAnswersOptimistic: React.Dispatch<React.SetStateAction<Answer[]>>;
  refetchRound: () => Promise<void>;
}

/**
 * Sincroniza em tempo real a rodada ativa (`rounds`) e suas respostas (`answers`).
 */
export function useRoundRealtime(room: Room | null, enabled = true): UseRoundRealtimeReturn {
  const [currentRound, setCurrentRound] = useState<Round | null>(null);
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [loadingRound, setLoadingRound] = useState(false);

  const answersRef = useRef<Answer[]>([]);
  answersRef.current = answers;

  const roomId = room?.id ?? null;
  const roomStatus = room?.status ?? 'LOBBY';
  const roomRoundNumber = room?.current_round ?? 0;

  const fetchAnswersForRound = useCallback(async (roundId: string) => {
    if (!supabase) return;
    const { data, error } = await supabase
      .from('answers')
      .select('*')
      .eq('round_id', roundId)
      .order('submitted_at', { ascending: true });

    if (error) {
      console.error('Erro ao buscar respostas da rodada:', error);
      return;
    }
    setAnswers((data ?? []) as Answer[]);
  }, []);

  const fetchCurrentRound = useCallback(async () => {
    if (!enabled || !supabase || !roomId) {
      setCurrentRound(null);
      setAnswers([]);
      setLoadingRound(false);
      return;
    }

    if (roomStatus === 'LOBBY' && roomRoundNumber === 0) {
      setCurrentRound(null);
      setAnswers([]);
      setLoadingRound(false);
      return;
    }

    setLoadingRound(true);
    try {
      let roundRow: Round | null = null;

      if (roomRoundNumber > 0) {
        const { data } = await supabase
          .from('rounds')
          .select('*')
          .eq('room_id', roomId)
          .eq('round_number', roomRoundNumber)
          .order('ends_at', { ascending: false, nullsFirst: false })
          .limit(1)
          .maybeSingle();

        if (data) {
          roundRow = data as Round;
        }
      }

      if (!roundRow) {
        const { data } = await supabase
          .from('rounds')
          .select('*')
          .eq('room_id', roomId)
          .order('round_number', { ascending: false })
          .order('ends_at', { ascending: false, nullsFirst: false })
          .limit(1)
          .maybeSingle();

        if (data) {
          roundRow = data as Round;
        }
      }

      setCurrentRound(roundRow);
      if (roundRow) {
        await fetchAnswersForRound(roundRow.id);
      } else {
        setAnswers([]);
      }
    } finally {
      setLoadingRound(false);
    }
  }, [enabled, roomId, roomStatus, roomRoundNumber, fetchAnswersForRound]);

  // Busca rodada sempre que a sala muda de status, número da rodada ou entrada de membro
  useEffect(() => {
    fetchCurrentRound();
  }, [fetchCurrentRound]);

  // Assina INSERT e UPDATE em `rounds` para a sala ativa
  useEffect(() => {
    if (!enabled || !supabase || !roomId) return;
    const client = supabase;

    const roundsChannel = client
      .channel(`db-rounds-${roomId}`)
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'rounds', filter: `room_id=eq.${roomId}` },
        (payload) => {
          const inserted = payload.new as Round;
          setCurrentRound((prev) => {
            if (!prev || inserted.round_number >= prev.round_number) {
              return inserted;
            }
            return prev;
          });
          setAnswers([]);
        }
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'rounds', filter: `room_id=eq.${roomId}` },
        (payload) => {
          const updated = payload.new as Round;
          setCurrentRound((prev) => (prev && prev.id === updated.id ? updated : prev));
        }
      )
      .subscribe();

    return () => {
      client.removeChannel(roundsChannel);
    };
  }, [enabled, roomId]);

  // Assina INSERT, UPDATE e DELETE em `answers` para a rodada atual
  const activeRoundId = currentRound?.id ?? null;

  useEffect(() => {
    if (!enabled || !supabase || !activeRoundId) return;
    const client = supabase;

    const answersChannel = client
      .channel(`db-answers-${activeRoundId}`)
      .on(
        'postgres_changes',
        {
          event: 'INSERT',
          schema: 'public',
          table: 'answers',
          filter: `round_id=eq.${activeRoundId}`,
        },
        (payload) => {
          const inserted = payload.new as Answer;
          setAnswers((prev) => {
            const exists = prev.some((a) => a.id === inserted.id || a.player_id === inserted.player_id);
            return exists
              ? prev.map((a) =>
                  a.id === inserted.id || a.player_id === inserted.player_id ? inserted : a
                )
              : [...prev, inserted];
          });
        }
      )
      .on(
        'postgres_changes',
        {
          event: 'UPDATE',
          schema: 'public',
          table: 'answers',
          filter: `round_id=eq.${activeRoundId}`,
        },
        (payload) => {
          const updated = payload.new as Answer;
          setAnswers((prev) => {
            const exists = prev.some((a) => a.id === updated.id || a.player_id === updated.player_id);
            return exists
              ? prev.map((a) =>
                  a.id === updated.id || a.player_id === updated.player_id ? updated : a
                )
              : [...prev, updated];
          });
        }
      )
      .on(
        'postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'answers' },
        (payload) => {
          const oldRow = payload.old as { id?: string; round_id?: string } | null;
          if (!oldRow?.id) {
            fetchAnswersForRound(activeRoundId);
            return;
          }
          const belongedHere =
            oldRow.round_id === activeRoundId ||
            answersRef.current.some((a) => a.id === oldRow.id);
          if (belongedHere) {
            setAnswers((prev) => prev.filter((a) => a.id !== oldRow.id));
          }
        }
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          fetchAnswersForRound(activeRoundId);
        }
      });

    return () => {
      client.removeChannel(answersChannel);
    };
  }, [enabled, activeRoundId, fetchAnswersForRound]);

  return {
    currentRound,
    answers,
    loadingRound,
    setCurrentRoundOptimistic: setCurrentRound,
    setAnswersOptimistic: setAnswers,
    refetchRound: fetchCurrentRound,
  };
}
