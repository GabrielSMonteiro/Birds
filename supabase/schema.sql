-- ==============================================================================
-- Voe Junto — ESQUEMA BASE DE BANCO DE DADOS (SUPABASE POSTGRES + REALTIME)
-- 1) Cole este script no SQL Editor do seu projeto Supabase e clique em "Run".
-- 2) Em produção, ATIVE "Allow anonymous sign-ins" em Authentication -> Providers
--    e rode em seguida `supabase/migrations/20261205_security_hardening.sql`
--    e `supabase/migrations/20261205_unique_bird_and_cron.sql`
--    para aplicar RLS restritivo, RPCs seguras, ave única e limpeza automática.
-- ==============================================================================

create extension if not exists "pgcrypto";

-- 1. Salas
create table if not exists rooms (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,                     -- Código de 4 caracteres ex: 'K7X2'
  host_token text not null,                      -- player_token do líder atual da sala
  status text not null default 'LOBBY'
    check (status in ('LOBBY', 'ANSWERING', 'GROUPING', 'BIRDS_FLYING', 'FINISHED')),
  mode text not null default 'POOL'
    check (mode in ('POOL', 'ROUNDS')),
  max_players int not null default 12,
  birds_pool int not null default 50,            -- Estoque central de pássaros no Ninho
  total_rounds int not null default 10,          -- Total de rodadas no modo ROUNDS
  current_round int not null default 0,
  timer_seconds int not null default 45,         -- 30, 45 ou 60 segundos
  special_rounds_enabled boolean not null default true, -- Habilita rodadas especiais (v2.2)
  used_question_ids int[] not null default '{}',
  created_at timestamptz not null default now()
);

-- 2. Jogadores
create table if not exists players (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references rooms(id) on delete cascade,
  player_token text not null,                    -- UUID persistido em localStorage (reconexão F5)
  name text not null,
  avatar_bird text not null,                     -- 'tucano', 'arara', 'bem-te-vi', etc.
  color text not null,                           -- Fundo pastel do pássaro
  birds_count int not null default 0,
  all_in_used boolean not null default false,    -- Ficha "Aposto Tudo!" (1x por partida, v2.2)
  is_connected boolean not null default true,
  joined_at timestamptz not null default now(),
  unique (room_id, player_token)
);

-- 3. Rodadas
create table if not exists rounds (
  id uuid primary key default gen_random_uuid(),
  room_id uuid not null references rooms(id) on delete cascade,
  round_number int not null,
  question_id int not null,
  question_text text not null,
  question_category text not null,
  modifier text not null default 'normal'
    check (modifier in ('normal', 'golden_nest', 'fast_wind', 'double_flock', 'forbidden_word')),
  forbidden_word text,                           -- Palavra proibida na rodada Bico Calado (v3.3)
  author_name text,                              -- Preenchido quando a pergunta veio da Cartola Secreta
  ends_at timestamptz,
  majority_group_ids text[] not null default '{}',
  created_at timestamptz not null default now()
);

-- 4. Respostas
create table if not exists answers (
  id uuid primary key default gen_random_uuid(),
  round_id uuid not null references rounds(id) on delete cascade,
  player_id uuid not null references players(id) on delete cascade,
  raw_text text not null,
  group_id text not null,
  -- Pode ser negativo (-1, -2, -3) quando o jogador devolve pássaros ao Ninho (Ninho Dourado / Aposto Tudo!)
  birds_received int not null default 0,
  is_all_in boolean not null default false,      -- Jogador ativou ficha "Aposto Tudo!" nesta rodada
  submitted_at timestamptz not null default now(),
  unique (round_id, player_id)
);

-- Índices úteis
create index if not exists idx_rooms_code on rooms(code);
create index if not exists idx_players_room_id on players(room_id);
create index if not exists idx_rounds_room_id on rounds(room_id);
create index if not exists idx_answers_round_id on answers(round_id);

-- ==============================================================================
-- ROW LEVEL SECURITY (RLS) — MVP SEM LOGIN OBRIGATÓRIO
-- ==============================================================================
-- ATENÇÃO (ENDURECIMENTO FUTURO):
-- Para o MVP com amigos, liberamos SELECT/INSERT/UPDATE/DELETE via anon key.
-- Em produção aberta ao público, recomenda-se:
-- 1) Ativar Anonymous Auth do Supabase (auth.uid()) no lugar de player_token em texto puro;
-- 2) Restringir UPDATE/DELETE em `players` apenas ao próprio auth.uid() ou ao host_token da sala;
-- 3) Restringir UPDATE/DELETE em `rooms` apenas ao host da sala;
-- 4) Mover transição de rodadas e cálculo de pontuação para RPC/Edge Functions com SECURITY DEFINER.

alter table rooms enable row level security;
alter table players enable row level security;
alter table rounds enable row level security;
alter table answers enable row level security;

drop policy if exists "MVP rooms select" on rooms;
drop policy if exists "MVP rooms insert" on rooms;
drop policy if exists "MVP rooms update" on rooms;
drop policy if exists "MVP rooms delete" on rooms;
create policy "MVP rooms select" on rooms for select to anon, authenticated using (true);
create policy "MVP rooms insert" on rooms for insert to anon, authenticated with check (true);
create policy "MVP rooms update" on rooms for update to anon, authenticated using (true) with check (true);
create policy "MVP rooms delete" on rooms for delete to anon, authenticated using (true);

drop policy if exists "MVP players select" on players;
drop policy if exists "MVP players insert" on players;
drop policy if exists "MVP players update" on players;
drop policy if exists "MVP players delete" on players;
create policy "MVP players select" on players for select to anon, authenticated using (true);
create policy "MVP players insert" on players for insert to anon, authenticated with check (true);
create policy "MVP players update" on players for update to anon, authenticated using (true) with check (true);
create policy "MVP players delete" on players for delete to anon, authenticated using (true);

drop policy if exists "MVP rounds select" on rounds;
drop policy if exists "MVP rounds insert" on rounds;
drop policy if exists "MVP rounds update" on rounds;
drop policy if exists "MVP rounds delete" on rounds;
create policy "MVP rounds select" on rounds for select to anon, authenticated using (true);
create policy "MVP rounds insert" on rounds for insert to anon, authenticated with check (true);
create policy "MVP rounds update" on rounds for update to anon, authenticated using (true) with check (true);
create policy "MVP rounds delete" on rounds for delete to anon, authenticated using (true);

drop policy if exists "MVP answers select" on answers;
drop policy if exists "MVP answers insert" on answers;
drop policy if exists "MVP answers update" on answers;
drop policy if exists "MVP answers delete" on answers;
create policy "MVP answers select" on answers for select to anon, authenticated using (true);
create policy "MVP answers insert" on answers for insert to anon, authenticated with check (true);
create policy "MVP answers update" on answers for update to anon, authenticated using (true) with check (true);
create policy "MVP answers delete" on answers for delete to anon, authenticated using (true);

-- ==============================================================================
-- REALTIME (Database -> Replication)
-- Garante entrega de eventos INSERT/UPDATE/DELETE para as 4 tabelas
-- ==============================================================================
alter table rooms replica identity full;
alter table players replica identity full;
alter table rounds replica identity full;
alter table answers replica identity full;

alter publication supabase_realtime add table rooms, players, rounds, answers;
