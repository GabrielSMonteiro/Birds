import React, { createContext, useContext, useEffect, useState, useMemo, useCallback } from 'react';
import { Room, Player, Round, Answer, BirdType, RoomStatus, GameMode, AnswerGroup } from '../types';
import { supabase, isSupabaseConfigured } from '../lib/supabase';
import { getRandomQuestion } from '../utils/questions';
import { autoGroupAnswers, calculateRoundScores } from '../utils/grouping';
import { sounds } from '../utils/audio';

interface GameContextType {
  room: Room | null;
  players: Player[];
  currentRound: Round | null;
  answers: Answer[];
  currentPlayer: Player | null;
  isHost: boolean;
  networkMode: 'supabase' | 'local';
  isConfigured: boolean;

  // Ações do Jogo
  createRoom: (hostName: string, bird: BirdType, options?: { mode?: GameMode; timer?: number }) => Promise<string>;
  joinRoom: (code: string, playerName: string, bird: BirdType) => Promise<boolean>;
  leaveRoom: () => void;
  updateRoomSettings: (settings: Partial<Room>) => Promise<void>;
  startGame: () => Promise<void>;
  submitAnswer: (text: string) => Promise<void>;
  updateAnswerGrouping: (groups: AnswerGroup[]) => Promise<void>;
  confirmGroupingAndFly: (groups: AnswerGroup[]) => Promise<void>;
  nextRound: () => Promise<void>;
  restartGame: () => Promise<void>;
}

const GameContext = createContext<GameContextType | undefined>(undefined);

const PLAYER_TOKEN_KEY = 'flock_player_token';
const ROOM_CODE_KEY = 'flock_room_code';

function getOrCreatePlayerToken(): string {
  let token = localStorage.getItem(PLAYER_TOKEN_KEY);
  if (!token) {
    token = 'usr_' + Math.random().toString(36).substring(2, 9) + Date.now().toString(36);
    localStorage.setItem(PLAYER_TOKEN_KEY, token);
  }
  return token;
}

export const GameProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [room, setRoom] = useState<Room | null>(null);
  const [players, setPlayers] = useState<Player[]>([]);
  const [currentRound, setCurrentRound] = useState<Round | null>(null);
  const [answers, setAnswers] = useState<Answer[]>([]);
  const [playerToken] = useState<string>(getOrCreatePlayerToken);
  const [networkMode] = useState<'supabase' | 'local'>(isSupabaseConfigured ? 'supabase' : 'local');

  const currentPlayer = useMemo(() => {
    return players.find(p => p.player_token === playerToken) || null;
  }, [players, playerToken]);

  const isHost = useMemo(() => {
    return Boolean(room && room.host_token === playerToken);
  }, [room, playerToken]);

  // Local BroadcastChannel para sincronização entre abas sem Supabase
  const broadcastRef = React.useRef<BroadcastChannel | null>(null);

  const broadcastLocalState = useCallback((type: string, payload: unknown) => {
    if (broadcastRef.current) {
      broadcastRef.current.postMessage({ type, payload });
    }
  }, []);

  // Inicializa BroadcastChannel quando tiver room.code
  useEffect(() => {
    if (!room?.code) return;

    const channelName = `flock_channel_${room.code}`;
    const channel = new BroadcastChannel(channelName);
    broadcastRef.current = channel;

    channel.onmessage = (event) => {
      const { type, payload } = event.data;
      if (type === 'SYNC_ALL') {
        const data = payload as { room: Room; players: Player[]; currentRound: Round | null; answers: Answer[] };
        setRoom(data.room);
        setPlayers(data.players);
        setCurrentRound(data.currentRound);
        setAnswers(data.answers);
      } else if (type === 'ROOM_UPDATED') {
        setRoom(payload as Room);
      } else if (type === 'PLAYERS_UPDATED') {
        setPlayers(payload as Player[]);
      } else if (type === 'ROUND_UPDATED') {
        setCurrentRound(payload as Round);
      } else if (type === 'ANSWERS_UPDATED') {
        setAnswers(payload as Answer[]);
      }
    };

    return () => {
      channel.close();
    };
  }, [room?.code]);

  // Sincronização em tempo real via Supabase quando configurado
  useEffect(() => {
    const client = supabase;
    if (!isSupabaseConfigured || !client || !room?.id) return;

    // Carregar estado inicial do banco
    const loadSupabaseState = async () => {
      const { data: roomData } = await client.from('rooms').select('*').eq('id', room.id).single();
      if (roomData) setRoom(roomData);

      const { data: playersData } = await client.from('players').select('*').eq('room_id', room.id);
      if (playersData) setPlayers(playersData);

      const { data: roundsData } = await client
        .from('rounds')
        .select('*')
        .eq('room_id', room.id)
        .order('round_number', { ascending: false })
        .limit(1);

      if (roundsData && roundsData.length > 0) {
        setCurrentRound(roundsData[0]);
        const { data: answersData } = await client.from('answers').select('*').eq('round_id', roundsData[0].id);
        if (answersData) setAnswers(answersData);
      }
    };

    loadSupabaseState();

    // Inscrever em canais de tempo real
    const channel = client
      .channel(`room_sync_${room.id}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'rooms', filter: `id=eq.${room.id}` }, (payload) => {
        setRoom(payload.new as Room);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'players', filter: `room_id=eq.${room.id}` }, async () => {
        const { data } = await client.from('players').select('*').eq('room_id', room.id);
        if (data) setPlayers(data);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'rounds', filter: `room_id=eq.${room.id}` }, (payload) => {
        setCurrentRound(payload.new as Round);
      })
      .on('postgres_changes', { event: '*', schema: 'public', table: 'answers' }, async () => {
        if (currentRound?.id) {
          const { data } = await client.from('answers').select('*').eq('round_id', currentRound.id);
          if (data) setAnswers(data);
        }
      })
      .subscribe();

    return () => {
      client.removeChannel(channel);
    };
  }, [room?.id, currentRound?.id]);

  // Recupera sala salva ao carregar
  useEffect(() => {
    const savedRoomCode = localStorage.getItem(ROOM_CODE_KEY);
    if (savedRoomCode && !room) {
      const rawLocalState = localStorage.getItem(`local_room_${savedRoomCode}`);
      if (rawLocalState) {
        try {
          const parsed = JSON.parse(rawLocalState);
          setRoom(parsed.room);
          setPlayers(parsed.players);
          setCurrentRound(parsed.currentRound);
          setAnswers(parsed.answers);
        } catch {}
      }
    }
  }, [room]);

  // Salva no localStorage em modo local para persistência de F5
  useEffect(() => {
    if (room?.code && networkMode === 'local') {
      localStorage.setItem(
        `local_room_${room.code}`,
        JSON.stringify({ room, players, currentRound, answers })
      );
    }
  }, [room, players, currentRound, answers, networkMode]);

  // ==========================================
  // AÇÕES
  // ==========================================

  const createRoom = async (hostName: string, bird: BirdType, options?: { mode?: GameMode; timer?: number }): Promise<string> => {
    const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
    let code = '';
    for (let i = 0; i < 4; i++) {
      code += chars.charAt(Math.floor(Math.random() * chars.length));
    }

    const newRoom: Room = {
      id: 'room_' + Date.now().toString(36),
      code,
      host_token: playerToken,
      status: 'LOBBY',
      mode: options?.mode || 'POOL',
      max_players: 12,
      birds_pool: 50,
      total_rounds: 10,
      current_round: 0,
      timer_seconds: options?.timer || 45,
      used_question_ids: [],
      created_at: new Date().toISOString(),
    };

    const hostPlayer: Player = {
      id: 'p_' + Date.now().toString(36),
      room_id: newRoom.id,
      player_token: playerToken,
      name: hostName,
      avatar_bird: bird,
      color: '#FF8A00',
      birds_count: 0,
      is_connected: true,
      joined_at: new Date().toISOString(),
    };

    if (isSupabaseConfigured && supabase) {
      try {
        const { data: dbRoom } = await supabase.from('rooms').insert({
          code: newRoom.code,
          host_token: newRoom.host_token,
          status: newRoom.status,
          mode: newRoom.mode,
          birds_pool: newRoom.birds_pool,
          total_rounds: newRoom.total_rounds,
          timer_seconds: newRoom.timer_seconds,
        }).select().single();

        if (dbRoom) {
          newRoom.id = dbRoom.id;
          hostPlayer.room_id = dbRoom.id;
          const { data: dbPlayer } = await supabase.from('players').insert({
            room_id: dbRoom.id,
            player_token: hostPlayer.player_token,
            name: hostPlayer.name,
            avatar_bird: hostPlayer.avatar_bird,
            color: hostPlayer.color,
          }).select().single();

          if (dbPlayer) hostPlayer.id = dbPlayer.id;
        }
      } catch (err) {
        console.warn('Erro ao criar sala no Supabase, usando modo local:', err);
      }
    }

    setRoom(newRoom);
    setPlayers([hostPlayer]);
    setCurrentRound(null);
    setAnswers([]);
    localStorage.setItem(ROOM_CODE_KEY, code);

    broadcastLocalState('SYNC_ALL', {
      room: newRoom,
      players: [hostPlayer],
      currentRound: null,
      answers: [],
    });

    sounds.playPop();
    return code;
  };

  const joinRoom = async (code: string, playerName: string, bird: BirdType): Promise<boolean> => {
    const cleanCode = code.trim().toUpperCase();

    if (isSupabaseConfigured && supabase) {
      try {
        const { data: dbRoom } = await supabase.from('rooms').select('*').eq('code', cleanCode).single();
        if (dbRoom) {
          const { data: dbPlayers } = await supabase.from('players').select('*').eq('room_id', dbRoom.id);
          const currentPlayers = dbPlayers || [];

          let player = currentPlayers.find(p => p.player_token === playerToken);
          if (!player) {
            const { data: newP } = await supabase.from('players').insert({
              room_id: dbRoom.id,
              player_token: playerToken,
              name: playerName,
              avatar_bird: bird,
              color: '#3B82F6',
            }).select().single();
            player = newP;
          }

          setRoom(dbRoom);
          setPlayers([...currentPlayers, player]);
          localStorage.setItem(ROOM_CODE_KEY, cleanCode);
          sounds.playPop();
          return true;
        }
      } catch (err) {
        console.warn('Erro ao conectar ao Supabase:', err);
      }
    }

    // Fallback local
    const rawLocal = localStorage.getItem(`local_room_${cleanCode}`);
    if (rawLocal) {
      const parsed = JSON.parse(rawLocal);
      const existingRoom: Room = parsed.room;
      let existingPlayers: Player[] = parsed.players;

      let me = existingPlayers.find(p => p.player_token === playerToken);
      if (!me) {
        me = {
          id: 'p_' + Date.now().toString(36) + Math.random().toString(36).substring(2, 5),
          room_id: existingRoom.id,
          player_token: playerToken,
          name: playerName,
          avatar_bird: bird,
          color: '#3B82F6',
          birds_count: 0,
          is_connected: true,
          joined_at: new Date().toISOString(),
        };
        existingPlayers = [...existingPlayers, me];
      }

      setRoom(existingRoom);
      setPlayers(existingPlayers);
      setCurrentRound(parsed.currentRound);
      setAnswers(parsed.answers || []);
      localStorage.setItem(ROOM_CODE_KEY, cleanCode);

      broadcastLocalState('PLAYERS_UPDATED', existingPlayers);
      sounds.playPop();
      return true;
    }

    return false;
  };

  const leaveRoom = () => {
    localStorage.removeItem(ROOM_CODE_KEY);
    setRoom(null);
    setPlayers([]);
    setCurrentRound(null);
    setAnswers([]);
  };

  const updateRoomSettings = async (settings: Partial<Room>) => {
    if (!room) return;
    const updated = { ...room, ...settings };
    setRoom(updated);

    if (isSupabaseConfigured && supabase) {
      await supabase.from('rooms').update(settings).eq('id', room.id);
    }
    broadcastLocalState('ROOM_UPDATED', updated);
  };

  const startGame = async () => {
    if (!room) return;

    const question = getRandomQuestion(room.used_question_ids);
    const endsAt = new Date(Date.now() + room.timer_seconds * 1000).toISOString();

    const newRound: Round = {
      id: 'round_' + Date.now().toString(36),
      room_id: room.id,
      round_number: room.current_round + 1,
      question_id: question.id,
      question_text: question.texto,
      question_category: question.categoria,
      ends_at: endsAt,
      majority_group_ids: [],
    };

    // Estoque de pássaros equilibrado: Math.max(30, numJogadores * 6)
    const initialPool = Math.max(30, players.length * 6);

    const updatedRoom: Room = {
      ...room,
      status: 'ANSWERING',
      current_round: newRound.round_number,
      birds_pool: room.current_round === 0 ? initialPool : room.birds_pool,
      used_question_ids: [...room.used_question_ids, question.id],
    };

    setRoom(updatedRoom);
    setCurrentRound(newRound);
    setAnswers([]);

    if (isSupabaseConfigured && supabase) {
      await supabase.from('rooms').update({
        status: updatedRoom.status,
        current_round: updatedRoom.current_round,
        birds_pool: updatedRoom.birds_pool,
        used_question_ids: updatedRoom.used_question_ids,
      }).eq('id', room.id);

      const { data: dbRound } = await supabase.from('rounds').insert({
        room_id: room.id,
        round_number: newRound.round_number,
        question_id: newRound.question_id,
        question_text: newRound.question_text,
        question_category: newRound.question_category,
        ends_at: endsAt,
      }).select().single();

      if (dbRound) newRound.id = dbRound.id;
    }

    broadcastLocalState('SYNC_ALL', {
      room: updatedRoom,
      players,
      currentRound: newRound,
      answers: [],
    });

    sounds.playCardFlip();
  };

  const submitAnswer = async (text: string) => {
    if (!room || !currentRound || !currentPlayer) return;

    const existingAnswer = answers.find(a => a.player_id === currentPlayer.id);
    if (existingAnswer) return;

    const newAnswer: Answer = {
      id: 'ans_' + Date.now().toString(36),
      round_id: currentRound.id,
      player_id: currentPlayer.id,
      raw_text: text.trim(),
      group_id: 'temp',
      birds_received: 0,
      submitted_at: new Date().toISOString(),
    };

    const updatedAnswers = [...answers, newAnswer];
    setAnswers(updatedAnswers);

    if (isSupabaseConfigured && supabase) {
      await supabase.from('answers').insert({
        round_id: currentRound.id,
        player_id: currentPlayer.id,
        raw_text: newAnswer.raw_text,
        group_id: newAnswer.group_id,
      });
    }

    broadcastLocalState('ANSWERS_UPDATED', updatedAnswers);
    sounds.playPop();

    // Se todos os jogadores responderam, o Host pode avançar ou o jogo avança para GROUPING
    if (updatedAnswers.length >= players.length) {
      setTimeout(() => {
        if (room.status === 'ANSWERING') {
          const autoGroups = autoGroupAnswers(updatedAnswers, players);
          const groupingRoom: Room = { ...room, status: 'GROUPING' };
          setRoom(groupingRoom);
          broadcastLocalState('ROOM_UPDATED', groupingRoom);
        }
      }, 500);
    }
  };

  const updateAnswerGrouping = async (groups: AnswerGroup[]) => {
    // Atualiza mapeamento de grupos em tempo real
    broadcastLocalState('GROUPS_UPDATED', groups);
  };

  const confirmGroupingAndFly = async (groups: AnswerGroup[]) => {
    if (!room || !currentRound) return;

    const scoreResult = calculateRoundScores(groups, players);

    // Atualiza contagem de pássaros dos jogadores
    let totalBirdsDeducted = 0;
    const updatedPlayers = players.map(p => {
      const penalty = scoreResult.playerPenalties[p.id] || 0;
      totalBirdsDeducted += penalty;
      return {
        ...p,
        birds_count: p.birds_count + penalty,
      };
    });

    const newPool = Math.max(0, room.birds_pool - totalBirdsDeducted);

    const updatedRoom: Room = {
      ...room,
      status: 'BIRDS_FLYING',
      birds_pool: newPool,
    };

    setPlayers(updatedPlayers);
    setRoom(updatedRoom);

    if (isSupabaseConfigured && supabase) {
      await supabase.from('rooms').update({
        status: 'BIRDS_FLYING',
        birds_pool: newPool,
      }).eq('id', room.id);

      for (const p of updatedPlayers) {
        await supabase.from('players').update({
          birds_count: p.birds_count,
        }).eq('id', p.id);
      }
    }

    broadcastLocalState('SYNC_ALL', {
      room: updatedRoom,
      players: updatedPlayers,
      currentRound,
      answers,
    });
  };

  const nextRound = async () => {
    if (!room || !currentRound) return;

    // Checa condição de fim de jogo
    const isFinished =
      (room.mode === 'POOL' && room.birds_pool <= 0) ||
      (room.mode === 'ROUNDS' && room.current_round >= room.total_rounds);

    if (isFinished) {
      const finishedRoom: Room = { ...room, status: 'FINISHED' };
      setRoom(finishedRoom);
      broadcastLocalState('ROOM_UPDATED', finishedRoom);
      return;
    }

    // Próxima rodada
    await startGame();
  };

  const restartGame = async () => {
    if (!room) return;
    const resetPlayers = players.map(p => ({ ...p, birds_count: 0 }));
    const resetRoom: Room = {
      ...room,
      status: 'LOBBY',
      current_round: 0,
      birds_pool: Math.max(30, players.length * 6),
      used_question_ids: [],
    };

    setRoom(resetRoom);
    setPlayers(resetPlayers);
    setCurrentRound(null);
    setAnswers([]);

    broadcastLocalState('SYNC_ALL', {
      room: resetRoom,
      players: resetPlayers,
      currentRound: null,
      answers: [],
    });
  };

  return (
    <GameContext.Provider
      value={{
        room,
        players,
        currentRound,
        answers,
        currentPlayer,
        isHost,
        networkMode,
        isConfigured: isSupabaseConfigured,
        createRoom,
        joinRoom,
        leaveRoom,
        updateRoomSettings,
        startGame,
        submitAnswer,
        updateAnswerGrouping,
        confirmGroupingAndFly,
        nextRound,
        restartGame,
      }}
    >
      {children}
    </GameContext.Provider>
  );
};

export const useGame = () => {
  const context = useContext(GameContext);
  if (!context) {
    throw new Error('useGame deve ser utilizado dentro de um GameProvider');
  }
  return context;
};
