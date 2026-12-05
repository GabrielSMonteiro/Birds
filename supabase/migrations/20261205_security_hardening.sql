-- ==============================================================================
-- Voe Junto — ETAPA 2: ENDURECIMENTO DE SEGURANÇA NO SUPABASE
-- (Anonymous Auth + RLS restritivo + CHECK constraints + Triggers + RPCs)
--
-- PRÉ-REQUISITO NO DASHBOARD DO SUPABASE:
--   Authentication -> Providers -> Anonymous Sign-Ins -> ATIVAR (Save)
--
-- Depois cole este script inteiro no SQL Editor do Supabase e clique em "Run".
-- É 100% idempotente (pode ser rodado novamente sem erro).
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. CHECK CONSTRAINTS (Anti-spam / Anti-DoS / Integridade de domínio)
-- ------------------------------------------------------------------------------
-- Limpa eventuais registros antigos fora do padrão antes de aplicar CHECKs
update public.players
set name = 'Pássaro'
where char_length(btrim(name)) = 0;

update public.players
set name = left(btrim(name), 24)
where char_length(name) > 24;

update public.answers
set raw_text = left(raw_text, 120)
where char_length(raw_text) > 120;

update public.answers
set group_id = left(group_id, 120)
where char_length(group_id) > 120;

update public.rounds
set question_text = left(question_text, 240)
where char_length(question_text) > 240;

update public.rounds
set question_category = left(question_category, 60)
where char_length(question_category) > 60;

alter table public.rooms drop constraint if exists chk_rooms_code_len;
alter table public.rooms add constraint chk_rooms_code_len
  check (char_length(code) between 4 and 8 and code = upper(code));

alter table public.rooms drop constraint if exists chk_rooms_bounds;
alter table public.rooms add constraint chk_rooms_bounds
  check (
    max_players between 2 and 12
    and birds_pool between 0 and 200
    and total_rounds between 1 and 50
    and current_round between 0 and 100
    and timer_seconds between 10 and 120
  );

alter table public.players drop constraint if exists chk_players_name_len;
alter table public.players add constraint chk_players_name_len
  check (char_length(btrim(name)) between 1 and 24);

alter table public.players drop constraint if exists chk_players_birds_bounds;
alter table public.players add constraint chk_players_birds_bounds
  check (birds_count between 0 and 999);

alter table public.players drop constraint if exists chk_players_valid_bird;
alter table public.players add constraint chk_players_valid_bird
  check (
    avatar_bird in (
      'tucano', 'arara', 'bem-te-vi', 'pombo', 'coruja', 'flamingo',
      'pinguim', 'beija-flor', 'calopsita', 'galo', 'patinho', 'pardal',
      'papagaio', 'pica-pau', 'pavao', 'corvo'
    )
  );

alter table public.rounds drop constraint if exists chk_rounds_text_len;
alter table public.rounds add constraint chk_rounds_text_len
  check (
    char_length(question_text) between 1 and 240
    and char_length(question_category) between 1 and 60
    and (forbidden_word is null or char_length(forbidden_word) <= 60)
    and (author_name is null or char_length(author_name) <= 32)
  );

alter table public.answers drop constraint if exists chk_answers_bounds;
alter table public.answers add constraint chk_answers_bounds
  check (
    char_length(raw_text) <= 120
    and char_length(group_id) between 1 and 120
    and birds_received between -10 and 20
  );

-- ------------------------------------------------------------------------------
-- 2. FUNÇÕES AUXILIARES DE AUTORIZAÇÃO (SECURITY DEFINER, search_path fixo)
-- ------------------------------------------------------------------------------
create or replace function public.is_room_host(p_room_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.rooms r
    where r.id = p_room_id
      and r.host_token = auth.uid()::text
  );
$$;

create or replace function public.is_room_member(p_room_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.players p
    where p.room_id = p_room_id
      and p.player_token = auth.uid()::text
  );
$$;

create or replace function public.is_player_owner(p_player_id uuid)
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1
    from public.players p
    where p.id = p_player_id
      and p.player_token = auth.uid()::text
  );
$$;

create or replace function public.get_round_room_id(p_round_id uuid)
returns uuid
language sql
stable
security definer
set search_path = public
as $$
  select r.room_id
  from public.rounds r
  where r.id = p_round_id
  limit 1;
$$;

revoke all on function public.is_room_host(uuid) from public;
revoke all on function public.is_room_member(uuid) from public;
revoke all on function public.is_player_owner(uuid) from public;
revoke all on function public.get_round_room_id(uuid) from public;
grant execute on function public.is_room_host(uuid) to authenticated;
grant execute on function public.is_room_member(uuid) to authenticated;
grant execute on function public.is_player_owner(uuid) to authenticated;
grant execute on function public.get_round_room_id(uuid) to authenticated;

-- ------------------------------------------------------------------------------
-- 3. TRIGGERS ANTI-TRAPAÇA (impede não-host de alterar pontuação no banco)
-- ------------------------------------------------------------------------------
create or replace function public.enforce_player_update_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Permite serviço administrativo / SQL Editor (auth.uid() is null) ou Host da sala
  if auth.uid() is null or public.is_room_host(old.room_id) then
    return new;
  end if;

  -- Jogador comum não pode trocar sala, token nem adulterar birds_count
  if new.room_id <> old.room_id
     or new.player_token <> old.player_token
     or new.birds_count <> old.birds_count then
    raise exception 'Apenas o líder da sala pode alterar a pontuação dos jogadores.';
  end if;

  -- Jogador comum não pode resetar all_in_used de true para false
  if old.all_in_used = true and new.all_in_used = false then
    raise exception 'Ficha Aposto Tudo já foi usada nesta partida.';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_enforce_player_update_guard on public.players;
create trigger trg_enforce_player_update_guard
  before update on public.players
  for each row
  execute function public.enforce_player_update_guard();

create or replace function public.enforce_answer_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  v_room_id uuid;
begin
  v_room_id := public.get_round_room_id(new.round_id);

  if auth.uid() is null or (v_room_id is not null and public.is_room_host(v_room_id)) then
    return new;
  end if;

  -- Jogador comum só pode gravar birds_received = 0
  if new.birds_received <> 0 then
    raise exception 'Apenas o líder pode registrar pontuação de respostas.';
  end if;

  if tg_op = 'UPDATE' and (new.player_id <> old.player_id or new.round_id <> old.round_id) then
    raise exception 'Não é permitido transferir autoria de resposta.';
  end if;

  return new;
end;
$$;

drop trigger if exists trg_enforce_answer_guard on public.answers;
create trigger trg_enforce_answer_guard
  before insert or update on public.answers
  for each row
  execute function public.enforce_answer_guard();

-- ------------------------------------------------------------------------------
-- 4. RPCs SEGURAS (SECURITY DEFINER)
-- ------------------------------------------------------------------------------

-- 4.1 Consulta segura de sala por código exato (sem listar salas nem vazar host_token)
create or replace function public.lookup_room_by_code(p_code text)
returns table (
  id uuid,
  code text,
  status text,
  mode text,
  max_players int,
  birds_pool int,
  total_rounds int,
  current_round int,
  timer_seconds int,
  special_rounds_enabled boolean,
  created_at timestamptz,
  players_count int,
  taken_birds text[],
  is_member boolean
)
language sql
security definer
set search_path = public
as $$
  select
    r.id,
    r.code,
    r.status,
    r.mode,
    r.max_players,
    r.birds_pool,
    r.total_rounds,
    r.current_round,
    r.timer_seconds,
    r.special_rounds_enabled,
    r.created_at,
    (select count(*)::int from public.players p where p.room_id = r.id) as players_count,
    coalesce(
      (select array_agg(p.avatar_bird) from public.players p where p.room_id = r.id),
      '{}'::text[]
    ) as taken_birds,
    (
      r.host_token = auth.uid()::text
      or exists (
        select 1
        from public.players p
        where p.room_id = r.id
          and p.player_token = auth.uid()::text
      )
    ) as is_member
  from public.rooms r
  where r.code = upper(btrim(p_code))
  limit 1;
$$;

-- 4.2 Entrada atômica em sala por código (valida lotação, ave e calcula pontuação tardia no servidor)
create or replace function public.join_room_by_code(
  p_code text,
  p_name text,
  p_avatar_bird text,
  p_color text
)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid text;
  v_room public.rooms%rowtype;
  v_existing public.players%rowtype;
  v_inserted public.players%rowtype;
  v_clean_name text;
  v_count int;
  v_bird_owner text;
  v_initial_birds int;
  v_latest_round_id uuid;
begin
  v_uid := auth.uid()::text;
  if v_uid is null then
    return jsonb_build_object('ok', false, 'error', 'Sessão anônima não iniciada.');
  end if;

  v_clean_name := left(btrim(coalesce(p_name, '')), 16);
  if char_length(v_clean_name) < 2 then
    return jsonb_build_object('ok', false, 'error', 'Digite um apelido com pelo menos 2 letras.');
  end if;

  select * into v_room
  from public.rooms
  where code = upper(btrim(p_code))
  for update;

  if not found then
    return jsonb_build_object('ok', false, 'error', 'Essa sala não existe mais.');
  end if;

  -- Já está na sala (clique duplo / F5)
  select * into v_existing
  from public.players
  where room_id = v_room.id and player_token = v_uid
  limit 1;

  if found then
    return jsonb_build_object('ok', true, 'already_in', true, 'player', to_jsonb(v_existing));
  end if;

  if v_room.status = 'FINISHED' then
    return jsonb_build_object('ok', false, 'error', 'Essa partida já terminou.');
  end if;

  select count(*)::int into v_count
  from public.players
  where room_id = v_room.id;

  if v_count >= v_room.max_players then
    return jsonb_build_object(
      'ok', false,
      'error', format('Essa sala já está lotada (%s/%s).', v_count, v_room.max_players)
    );
  end if;

  select p.name into v_bird_owner
  from public.players p
  where p.room_id = v_room.id and p.avatar_bird = p_avatar_bird
  limit 1;

  if found then
    return jsonb_build_object(
      'ok', false,
      'code', 'BIRD_TAKEN',
      'bird_owner', v_bird_owner,
      'error', format('%s acabou de pegar esse pássaro.', v_bird_owner)
    );
  end if;

  -- Pontuação justa calculada no servidor para quem entra com partida em andamento
  if v_room.status = 'LOBBY' or (v_room.status = 'ANSWERING' and coalesce(v_room.current_round, 0) <= 1) then
    v_initial_birds := 0;
  else
    select coalesce(max(birds_count), 0)::int into v_initial_birds
    from public.players
    where room_id = v_room.id;
  end if;

  insert into public.players (
    room_id, player_token, name, avatar_bird, color, birds_count, is_connected
  ) values (
    v_room.id, v_uid, v_clean_name, p_avatar_bird, left(coalesce(p_color, '#FFF3B0'), 24), v_initial_birds, true
  )
  returning * into v_inserted;

  -- Marca entrada tardia na rodada ativa se entrou em GROUPING ou BIRDS_FLYING
  if v_room.status in ('GROUPING', 'BIRDS_FLYING') then
    select r.id into v_latest_round_id
    from public.rounds r
    where r.room_id = v_room.id
    order by r.round_number desc, r.ends_at desc nulls last
    limit 1;

    if v_latest_round_id is not null then
      insert into public.answers (
        round_id, player_id, raw_text, group_id, birds_received, submitted_at
      ) values (
        v_latest_round_id, v_inserted.id, '__LATE_JOIN__', '__LATE_JOIN__', 0, now()
      )
      on conflict (round_id, player_id) do update
      set raw_text = '__LATE_JOIN__', group_id = '__LATE_JOIN__', birds_received = 0;
    end if;
  end if;

  return jsonb_build_object('ok', true, 'already_in', false, 'player', to_jsonb(v_inserted));
end;
$$;

-- 4.3 Assumir liderança quando o Host fica offline (apenas membros reais da sala)
create or replace function public.claim_room_host(p_room_id uuid)
returns jsonb
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid text;
begin
  v_uid := auth.uid()::text;
  if v_uid is null or not public.is_room_member(p_room_id) then
    return jsonb_build_object('ok', false, 'error', 'Apenas jogadores da sala podem assumir a liderança.');
  end if;

  update public.rooms
  set host_token = v_uid
  where id = p_room_id;

  return jsonb_build_object('ok', true);
end;
$$;

-- 4.4 Saída atômica da sala (transfere host se necessário e apaga sala se zerar humanos)
create or replace function public.leave_room_safe(p_room_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
declare
  v_uid text;
  v_room public.rooms%rowtype;
  v_next_host_token text;
begin
  v_uid := auth.uid()::text;
  if v_uid is null then
    return;
  end if;

  select * into v_room
  from public.rooms
  where id = p_room_id
  for update;

  if not found then
    return;
  end if;

  delete from public.players
  where room_id = p_room_id and player_token = v_uid;

  select p.player_token into v_next_host_token
  from public.players p
  where p.room_id = p_room_id
    and p.player_token not like 'bot_%'
  order by p.joined_at asc
  limit 1;

  if v_next_host_token is null then
    delete from public.rooms where id = p_room_id;
  elsif v_room.host_token = v_uid then
    update public.rooms
    set host_token = v_next_host_token
    where id = p_room_id;
  end if;
end;
$$;

-- 4.5 Limpeza de salas abandonadas (> 24 horas)
create or replace function public.cleanup_stale_rooms()
returns int
language plpgsql
security definer
set search_path = public
as $$
declare
  v_deleted int;
begin
  delete from public.rooms
  where created_at < now() - interval '24 hours';
  get diagnostics v_deleted = row_count;
  return v_deleted;
end;
$$;

revoke all on function public.lookup_room_by_code(text) from public;
revoke all on function public.join_room_by_code(text, text, text, text) from public;
revoke all on function public.claim_room_host(uuid) from public;
revoke all on function public.leave_room_safe(uuid) from public;
revoke all on function public.cleanup_stale_rooms() from public;

grant execute on function public.lookup_room_by_code(text) to authenticated;
grant execute on function public.join_room_by_code(text, text, text, text) to authenticated;
grant execute on function public.claim_room_host(uuid) to authenticated;
grant execute on function public.leave_room_safe(uuid) to authenticated;

-- Opcional (se a extensão pg_cron estiver habilitada no seu projeto Supabase):
-- select cron.schedule('voe-junto-cleanup-rooms', '0 * * * *', $$select public.cleanup_stale_rooms();$$);

-- ------------------------------------------------------------------------------
-- 5. POLÍTICAS RLS RESTRITIVAS (somente `authenticated` via Anonymous Auth)
-- ------------------------------------------------------------------------------
alter table public.rooms enable row level security;
alter table public.players enable row level security;
alter table public.rounds enable row level security;
alter table public.answers enable row level security;

-- Remove políticas MVP abertas anteriores
drop policy if exists "MVP rooms select" on public.rooms;
drop policy if exists "MVP rooms insert" on public.rooms;
drop policy if exists "MVP rooms update" on public.rooms;
drop policy if exists "MVP rooms delete" on public.rooms;

drop policy if exists "MVP players select" on public.players;
drop policy if exists "MVP players insert" on public.players;
drop policy if exists "MVP players update" on public.players;
drop policy if exists "MVP players delete" on public.players;

drop policy if exists "MVP rounds select" on public.rounds;
drop policy if exists "MVP rounds insert" on public.rounds;
drop policy if exists "MVP rounds update" on public.rounds;
drop policy if exists "MVP rounds delete" on public.rounds;

drop policy if exists "MVP answers select" on public.answers;
drop policy if exists "MVP answers insert" on public.answers;
drop policy if exists "MVP answers update" on public.answers;
drop policy if exists "MVP answers delete" on public.answers;

-- Remove políticas endurecidas anteriores (idempotência)
drop policy if exists "Rooms select member or host" on public.rooms;
drop policy if exists "Rooms insert own host" on public.rooms;
drop policy if exists "Rooms update host only" on public.rooms;
drop policy if exists "Rooms delete host only" on public.rooms;

drop policy if exists "Players select same room" on public.players;
drop policy if exists "Players insert self or host bot" on public.players;
drop policy if exists "Players insert host only" on public.players;
drop policy if exists "Players update self or host" on public.players;
drop policy if exists "Players delete self or host" on public.players;

drop policy if exists "Rounds select room member" on public.rounds;
drop policy if exists "Rounds write host only" on public.rounds;
drop policy if exists "Rounds update host only" on public.rounds;
drop policy if exists "Rounds delete host only" on public.rounds;

drop policy if exists "Answers select room member" on public.answers;
drop policy if exists "Answers insert self or host" on public.answers;
drop policy if exists "Answers update self or host" on public.answers;
drop policy if exists "Answers delete host only" on public.answers;

-- ROOMS
create policy "Rooms select member or host"
  on public.rooms for select to authenticated
  using (host_token = auth.uid()::text or public.is_room_member(id));

create policy "Rooms insert own host"
  on public.rooms for insert to authenticated
  with check (host_token = auth.uid()::text);

create policy "Rooms update host only"
  on public.rooms for update to authenticated
  using (host_token = auth.uid()::text)
  with check (host_token = auth.uid()::text or public.is_room_member(id));

create policy "Rooms delete host only"
  on public.rooms for delete to authenticated
  using (host_token = auth.uid()::text);

-- PLAYERS
create policy "Players select same room"
  on public.players for select to authenticated
  using (
    player_token = auth.uid()::text
    or public.is_room_member(room_id)
    or public.is_room_host(room_id)
  );

create policy "Players insert host only"
  on public.players for insert to authenticated
  with check (
    public.is_room_host(room_id)
    and (player_token = auth.uid()::text or player_token like 'bot_%')
  );

create policy "Players update self or host"
  on public.players for update to authenticated
  using (player_token = auth.uid()::text or public.is_room_host(room_id))
  with check (player_token = auth.uid()::text or public.is_room_host(room_id));

create policy "Players delete self or host"
  on public.players for delete to authenticated
  using (player_token = auth.uid()::text or public.is_room_host(room_id));

-- ROUNDS
create policy "Rounds select room member"
  on public.rounds for select to authenticated
  using (public.is_room_member(room_id) or public.is_room_host(room_id));

create policy "Rounds write host only"
  on public.rounds for insert to authenticated
  with check (public.is_room_host(room_id));

create policy "Rounds update host only"
  on public.rounds for update to authenticated
  using (public.is_room_host(room_id))
  with check (public.is_room_host(room_id));

create policy "Rounds delete host only"
  on public.rounds for delete to authenticated
  using (public.is_room_host(room_id));

-- ANSWERS
create policy "Answers select room member"
  on public.answers for select to authenticated
  using (
    public.is_room_member(public.get_round_room_id(round_id))
    or public.is_room_host(public.get_round_room_id(round_id))
  );

create policy "Answers insert self or host"
  on public.answers for insert to authenticated
  with check (
    public.is_player_owner(player_id)
    or public.is_room_host(public.get_round_room_id(round_id))
  );

create policy "Answers update self or host"
  on public.answers for update to authenticated
  using (
    public.is_player_owner(player_id)
    or public.is_room_host(public.get_round_room_id(round_id))
  )
  with check (
    public.is_player_owner(player_id)
    or public.is_room_host(public.get_round_room_id(round_id))
  );

create policy "Answers delete host only"
  on public.answers for delete to authenticated
  using (public.is_room_host(public.get_round_room_id(round_id)));
