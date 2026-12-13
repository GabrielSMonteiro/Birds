import { useCallback, useEffect, useRef, useState } from 'react';
import { supabase, isSupabaseConfigured, supabaseConfigError } from '../lib/supabase';
import { lookupRoomByCode } from '../services/gameActions';
import type { Player, Room } from '../types/game';

interface UseRoomRealtimeParams {
  roomCode: string;
  playerToken: string;
  /** Só anuncia presença quando o jogador já entrou na sala */
  trackPresence?: boolean;
  /** Aguarda sessão anônima estar pronta antes de consultar sob RLS restritivo */
  enabled?: boolean;
}

interface UseRoomRealtimeReturn {
  room: Room | null;
  players: Player[];
  previewTakenBirds: string[];
  previewPlayersCount: number;
  onlineTokens: Set<string>;
  loading: boolean;
  notFound: boolean;
  error: string | null;
  refetch: () => Promise<void>;
  setRoomOptimistic: React.Dispatch<React.SetStateAction<Room | null>>;
  setPlayersOptimistic: React.Dispatch<React.SetStateAction<Player[]>>;
}

function sortByJoinedAt(list: Player[]): Player[] {
  return [...list].sort(
    (a, b) => new Date(a.joined_at).getTime() - new Date(b.joined_at).getTime()
  );
}

export function useRoomRealtime({
  roomCode,
  playerToken,
  trackPresence = false,
  enabled = true,
}: UseRoomRealtimeParams): UseRoomRealtimeReturn {
  const [room, setRoom] = useState<Room | null>(null);
  const [players, setPlayers] = useState<Player[]>([]);
  const [previewTakenBirds, setPreviewTakenBirds] = useState<string[]>([]);
  const [previewPlayersCount, setPreviewPlayersCount] = useState<number>(0);
  const [onlineTokens, setOnlineTokens] = useState<Set<string>>(new Set());
  const [loading, setLoading] = useState(true);
  const [notFound, setNotFound] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const normalizedCode = roomCode.trim().toUpperCase();
  const roomIdRef = useRef<string | null>(null);
  const playersRef = useRef<Player[]>([]);
  playersRef.current = players;

  const fetchPlayers = useCallback(async (roomId: string) => {
    if (!supabase) return;
    const { data, error: playersError } = await supabase
      .from('players')
      .select('*')
      .eq('room_id', roomId)
      .order('joined_at', { ascending: true });

    if (playersError) {
      console.error('Erro ao buscar jogadores:', playersError);
      return;
    }
    setPlayers(sortByJoinedAt((data ?? []) as Player[]));
  }, []);

  const fetchRoomAndPlayers = useCallback(async () => {
    if (!enabled) return;

    if (!isSupabaseConfigured || !supabase) {
      setError(supabaseConfigError ?? 'Supabase não configurado.');
      setLoading(false);
      return;
    }

    if (!normalizedCode) {
      setNotFound(true);
      setLoading(false);
      return;
    }

    setError(null);

    const { data: roomData, error: roomError } = await supabase
      .from('rooms')
      .select('*')
      .eq('code', normalizedCode)
      .maybeSingle();

    if (roomError) {
      setError(`Não foi possível carregar a sala: ${roomError.message}`);
      setLoading(false);
      return;
    }

    if (!roomData) {
      // Sob RLS restritivo, convidado novo ainda não vê `rooms` direto — usa RPC segura por código
      if (typeof supabase.rpc === 'function') {
        try {
          const preview = await lookupRoomByCode(normalizedCode, playerToken);
          if (preview) {
            roomIdRef.current = preview.room.id;
            setRoom(preview.room);
            setPlayers([]);
            setPreviewTakenBirds(preview.takenBirds);
            setPreviewPlayersCount(preview.playersCount);
            setNotFound(false);
            setLoading(false);
            return;
          }
        } catch (lookupErr) {
          const msg = lookupErr instanceof Error ? lookupErr.message : 'Erro ao consultar sala.';
          setError(`Não foi possível carregar a sala: ${msg}`);
          setLoading(false);
          return;
        }
      }

      roomIdRef.current = null;
      setRoom(null);
      setPlayers([]);
      setPreviewTakenBirds([]);
      setPreviewPlayersCount(0);
      setNotFound(true);
      setLoading(false);
      return;
    }

    const typedRoom = roomData as Room;
    roomIdRef.current = typedRoom.id;
    setRoom(typedRoom);
    setPreviewTakenBirds([]);
    setPreviewPlayersCount(0);
    setNotFound(false);

    await fetchPlayers(typedRoom.id);
    setLoading(false);
  }, [enabled, normalizedCode, playerToken, fetchPlayers]);

  // Carga inicial
  useEffect(() => {
    if (!enabled) return;
    setLoading(true);
    setNotFound(false);
    fetchRoomAndPlayers();
  }, [enabled, fetchRoomAndPlayers]);

  // Assinatura Postgres Changes (rooms + players)
  const roomId = room?.id ?? null;

  useEffect(() => {
    if (!supabase || !roomId) return;
    const client = supabase;

    const dbChannel = client
      .channel(`db-room-${roomId}`)
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'rooms', filter: `id=eq.${roomId}` },
        (payload) => {
          const nextRoom = payload.new as Room;
          const prevHost = (payload.old as Partial<Room> | null)?.host_token;
          setRoom((curr) => {
            const hostChanged =
              (prevHost && prevHost !== nextRoom.host_token) ||
              (curr && curr.host_token !== nextRoom.host_token);
            if (hostChanged) {
              void fetchPlayers(roomId);
            }
            return nextRoom;
          });
        }
      )
      .on(
        'postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'rooms' },
        (payload) => {
          const oldId = (payload.old as { id?: string } | null)?.id;
          if (!oldId || oldId === roomId) {
            setRoom(null);
            setPlayers([]);
            setNotFound(true);
          }
        }
      )
      .on(
        'postgres_changes',
        { event: 'INSERT', schema: 'public', table: 'players', filter: `room_id=eq.${roomId}` },
        (payload) => {
          const inserted = payload.new as Player;
          setPlayers((prev) => {
            const exists = prev.some((p) => p.id === inserted.id);
            const next = exists
              ? prev.map((p) => (p.id === inserted.id ? inserted : p))
              : [...prev, inserted];
            return sortByJoinedAt(next);
          });
        }
      )
      .on(
        'postgres_changes',
        { event: 'UPDATE', schema: 'public', table: 'players', filter: `room_id=eq.${roomId}` },
        (payload) => {
          const updated = payload.new as Player;
          setPlayers((prev) =>
            sortByJoinedAt(prev.map((p) => (p.id === updated.id ? updated : p)))
          );
        }
      )
      .on(
        'postgres_changes',
        { event: 'DELETE', schema: 'public', table: 'players' },
        (payload) => {
          const oldRow = payload.old as { id?: string; room_id?: string } | null;
          if (!oldRow?.id) {
            fetchPlayers(roomId);
            return;
          }
          const belongedHere =
            oldRow.room_id === roomId ||
            playersRef.current.some((p) => p.id === oldRow.id);
          if (belongedHere) {
            setPlayers((prev) => prev.filter((p) => p.id !== oldRow.id));
          }
        }
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          // Sincroniza estado mais recente assim que o WebSocket conecta
          fetchPlayers(roomId);
        }
      });

    return () => {
      client.removeChannel(dbChannel);
    };
  }, [roomId, fetchPlayers]);

  // Assinatura Realtime Presence no canal `room:${room.code}`
  const activeCode = room?.code ?? null;

  useEffect(() => {
    if (!supabase || !activeCode) return;
    const client = supabase;
    let leaveSyncTimer: number | null = null;

    const presenceChannel = client.channel(`room:${activeCode}`, {
      config: {
        presence: {
          key: playerToken,
        },
      },
    });

    const syncOnline = () => {
      const state = presenceChannel.presenceState<{ player_token?: string }>();
      const tokens = new Set<string>();
      Object.entries(state).forEach(([key, presences]) => {
        if (key) tokens.add(key);
        presences.forEach((entry) => {
          if (entry.player_token) tokens.add(entry.player_token);
        });
      });
      setOnlineTokens(tokens);
    };

    const handlePresenceLeave = () => {
      syncOnline();
      // Revalida lista de jogadores no banco caso o evento DELETE tenha sido filtrado por RLS
      if (roomId) {
        if (leaveSyncTimer !== null) window.clearTimeout(leaveSyncTimer);
        leaveSyncTimer = window.setTimeout(() => {
          leaveSyncTimer = null;
          void fetchPlayers(roomId);
        }, 1200);
      }
    };

    presenceChannel
      .on('presence', { event: 'sync' }, syncOnline)
      .on('presence', { event: 'join' }, syncOnline)
      .on('presence', { event: 'leave' }, handlePresenceLeave)
      .subscribe(async (status) => {
        if (status === 'SUBSCRIBED' && trackPresence) {
          await presenceChannel.track({
            player_token: playerToken,
            online_at: new Date().toISOString(),
          });
        }
      });

    return () => {
      if (leaveSyncTimer !== null) window.clearTimeout(leaveSyncTimer);
      client.removeChannel(presenceChannel);
    };
  }, [activeCode, roomId, playerToken, trackPresence, fetchPlayers]);

  return {
    room,
    players,
    previewTakenBirds,
    previewPlayersCount,
    onlineTokens,
    loading,
    notFound,
    error,
    refetch: fetchRoomAndPlayers,
    setRoomOptimistic: setRoom,
    setPlayersOptimistic: setPlayers,
  };
}
