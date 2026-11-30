-- ==============================================================================
-- SEGUE O BANDO - ESQUEMA DE BANCO DE DADOS SUPABASE
-- Cole este script no SQL Editor do seu projeto Supabase (https://supabase.com)
-- ==============================================================================

-- 1. Habilitar extensão para geração de UUID
create extension if not exists "uuid-ossp";

-- 2. Tabela de Salas (rooms)
create table if not exists rooms (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,                      -- Código da sala ex: 'X9K2'
  host_token text not null,                       -- Token do jogador que criou a sala
  status text not null default 'LOBBY',           -- LOBBY | ANSWERING | GROUPING | BIRDS_FLYING | FINISHED
  mode text not null default 'POOL',              -- POOL (estoque de pássaros) | ROUNDS (rodadas fixas)
  max_players int not null default 12,
  birds_pool int not null default 50,             -- Estoque central de pássaros (Ninho)
  total_rounds int not null default 10,
  current_round int not null default 0,
  timer_seconds int not null default 45,
  used_question_ids int[] default '{}',
  created_at timestamptz default now()
);

-- 3. Tabela de Jogadores (players)
create table if not exists players (
  id uuid primary key default gen_random_uuid(),
  room_id uuid references rooms(id) on delete cascade not null,
  player_token text not null,                     -- UUID local para reconexão
  name text not null,
  avatar_bird text not null,                      -- 'tucano', 'arara', 'coruja', etc.
  color text not null,
  birds_count int not null default 0,             -- Pássaros acumulados (penalidades)
  is_connected boolean default true,
  joined_at timestamptz default now(),
  unique(room_id, player_token)
);

-- 4. Tabela de Rodadas (rounds)
create table if not exists rounds (
  id uuid primary key default gen_random_uuid(),
  room_id uuid references rooms(id) on delete cascade not null,
  round_number int not null,
  question_id int not null,
  question_text text not null,
  question_category text not null,
  ends_at timestamptz,
  majority_group_ids text[] default '{}',
  created_at timestamptz default now()
);

-- 5. Tabela de Respostas (answers)
create table if not exists answers (
  id uuid primary key default gen_random_uuid(),
  round_id uuid references rounds(id) on delete cascade not null,
  player_id uuid references players(id) on delete cascade not null,
  raw_text text not null,
  group_id text not null,                         -- ID do grupo/galho de equivalência
  birds_received int default 0,                   -- Pássaros recebidos nesta rodada (0, 1 ou 2)
  submitted_at timestamptz default now(),
  unique(round_id, player_id)
);

-- 6. Habilitar Row Level Security (RLS) permissivo para party game anônimo
alter table rooms enable row level security;
alter table players enable row level security;
alter table rounds enable row level security;
alter table answers enable row level security;

-- Políticas de acesso público para party game sem login obrigatório:
create policy "Acesso público total a rooms" on rooms for all using (true) with check (true);
create policy "Acesso público total a players" on players for all using (true) with check (true);
create policy "Acesso público total a rounds" on rounds for all using (true) with check (true);
create policy "Acesso público total a answers" on answers for all using (true) with check (true);

-- 7. Publicação para Supabase Realtime
-- Execute para adicionar as tabelas à publicação de tempo real
begin;
  drop publication if exists supabase_realtime;
  create publication supabase_realtime;
commit;

alter publication supabase_realtime add table rooms;
alter publication supabase_realtime add table players;
alter publication supabase_realtime add table rounds;
alter publication supabase_realtime add table answers;

-- Índices de performance
create index if not exists idx_rooms_code on rooms(code);
create index if not exists idx_players_room on players(room_id);
create index if not exists idx_rounds_room on rounds(room_id);
create index if not exists idx_answers_round on answers(round_id);
