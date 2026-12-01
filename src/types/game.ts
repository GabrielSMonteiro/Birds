import type { BirdId } from '../components/birds/BirdAvatar';

export type RoomStatus = 'LOBBY' | 'ANSWERING' | 'GROUPING' | 'BIRDS_FLYING' | 'FINISHED';
export type GameMode = 'POOL' | 'ROUNDS';
export type RoundModifier =
  | 'normal'
  | 'golden_nest'
  | 'fast_wind'
  | 'double_flock'
  | 'forbidden_word';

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
  special_rounds_enabled?: boolean;
  used_question_ids: number[];
  created_at: string;
}

export interface Player {
  id: string;
  room_id: string;
  player_token: string;
  name: string;
  avatar_bird: BirdId;
  color: string;
  birds_count: number;
  all_in_used?: boolean;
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
  modifier?: RoundModifier;
  forbidden_word?: string | null;
  author_name?: string | null;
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
  is_all_in?: boolean;
  submitted_at: string;
}
