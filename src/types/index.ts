export type RoomStatus = 'LOBBY' | 'ANSWERING' | 'GROUPING' | 'BIRDS_FLYING' | 'FINISHED';
export type GameMode = 'POOL' | 'ROUNDS';

export interface Room {
  id: string;
  code: string;
  host_token: string;
  status: RoomStatus;
  mode: GameMode;
  max_players: number;
  birds_pool: number;
  total_rounds: number;
  current_round: number;
  timer_seconds: number;
  used_question_ids: number[];
  created_at: string;
}

export interface Player {
  id: string;
  room_id: string;
  player_token: string;
  name: string;
  avatar_bird: BirdType;
  color: string;
  birds_count: number;
  is_connected: boolean;
  joined_at: string;
}

export interface Round {
  id: string;
  room_id: string;
  round_number: number;
  question_id: number;
  question_text: string;
  question_category: string;
  ends_at: string | null;
  majority_group_ids: string[];
  created_at?: string;
}

export interface Answer {
  id: string;
  round_id: string;
  player_id: string;
  raw_text: string;
  group_id: string;
  birds_received: number;
  submitted_at: string;
}

export interface Question {
  id: number;
  categoria: string;
  texto: string;
}

export type BirdType = 
  | 'tucano'
  | 'arara'
  | 'bemtevi'
  | 'pombo'
  | 'coruja'
  | 'flamingo'
  | 'pinguim'
  | 'beijaflor'
  | 'calopsita'
  | 'galo'
  | 'patinho'
  | 'pardal';

export interface BirdDef {
  id: BirdType;
  name: string;
  species: string;
  color: string;
  secondaryColor: string;
  description: string;
  personality: string;
}

export interface AnswerGroup {
  id: string;
  displayTitle: string;
  answers: {
    answerId: string;
    playerId: string;
    playerName: string;
    playerAvatar: BirdType;
    playerColor: string;
    text: string;
  }[];
  isMajority?: boolean;
}
