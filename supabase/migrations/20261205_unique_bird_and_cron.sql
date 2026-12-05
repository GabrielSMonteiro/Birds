-- ==============================================================================
-- Voe Junto — ENDURECIMENTO EXTRA DE BANCO (Ave única + Limpeza automática pg_cron)
--
-- Pré-requisito opcional para o agendamento automático:
--   No Dashboard do Supabase -> Database -> Extensions -> pesquise "pg_cron" e ATIVE.
--   (Mesmo sem pg_cron ativo, o índice único e as funções serão criados sem erro;
--    basta ativar pg_cron depois e rodar este script novamente — é 100% idempotente.)
-- ==============================================================================

-- ------------------------------------------------------------------------------
-- 1. SANEAMENTO + ÍNDICE ÚNICO (room_id, avatar_bird) EM public.players
--    Elimina corrida quando dois jogadores escolhem o mesmo pássaro no mesmo ms.
-- ------------------------------------------------------------------------------
do $$
declare
  v_all_birds constant text[] := array[
    'tucano', 'arara', 'bem-te-vi', 'pombo', 'coruja', 'flamingo',
    'pinguim', 'beija-flor', 'calopsita', 'galo', 'patinho', 'pardal',
    'papagaio', 'pica-pau', 'pavao', 'corvo'
  ];
  v_dup record;
  v_free_bird text;
begin
  for v_dup in
    select id, room_id
    from (
      select
        id,
        room_id,
        row_number() over (partition by room_id, avatar_bird order by joined_at asc, id asc) as rn
      from public.players
    ) ranked
    where rn > 1
  loop
    select b into v_free_bird
    from unnest(v_all_birds) as b
    where not exists (
      select 1
      from public.players p
      where p.room_id = v_dup.room_id
        and p.avatar_bird = b
    )
    limit 1;

    if v_free_bird is not null then
      update public.players
      set avatar_bird = v_free_bird
      where id = v_dup.id;
    end if;
  end loop;
end;
$$;

create unique index if not exists idx_players_unique_room_bird
  on public.players (room_id, avatar_bird);

-- ------------------------------------------------------------------------------
-- 2. LIMPEZA DE USUÁRIOS ANÔNIMOS INATIVOS (> 30 DIAS) PARA ECONOMIZAR COTA MAU
-- ------------------------------------------------------------------------------
create or replace function public.cleanup_stale_anonymous_users()
returns int
language plpgsql
security definer
set search_path = public, auth
as $$
declare
  v_deleted int;
begin
  delete from auth.users u
  where u.is_anonymous = true
    and coalesce(u.last_sign_in_at, u.created_at) < now() - interval '30 days'
    and not exists (
      select 1 from public.players p where p.player_token = u.id::text
    )
    and not exists (
      select 1 from public.rooms r where r.host_token = u.id::text
    );

  get diagnostics v_deleted = row_count;
  return v_deleted;
end;
$$;

revoke all on function public.cleanup_stale_anonymous_users() from public;
revoke all on function public.cleanup_stale_anonymous_users() from anon;
revoke all on function public.cleanup_stale_anonymous_users() from authenticated;

-- Garante que cleanup_stale_rooms também exista (caso rodado isoladamente)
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

revoke all on function public.cleanup_stale_rooms() from public;
revoke all on function public.cleanup_stale_rooms() from anon;
revoke all on function public.cleanup_stale_rooms() from authenticated;

-- ------------------------------------------------------------------------------
-- 3. AGENDAMENTO AUTOMÁTICO VIA pg_cron (100% IDEMPOTENTE)
--    - Salas abandonadas (> 24h): todo dia às 04:00 UTC
--    - Usuários anônimos inativos (> 30 dias): todo domingo às 04:30 UTC
-- ------------------------------------------------------------------------------
do $$
declare
  v_job record;
begin
  if to_regclass('cron.job') is null then
    begin
      create extension if not exists pg_cron with schema pg_catalog;
    exception
      when others then
        raise notice 'pg_cron ainda não está habilitado. Ative em Database -> Extensions -> pg_cron e rode este script novamente.';
        return;
    end;
  end if;

  if to_regclass('cron.job') is null then
    raise notice 'Schema cron indisponível. Ative pg_cron em Database -> Extensions e rode este script novamente.';
    return;
  end if;

  for v_job in
    select jobid
    from cron.job
    where jobname in ('voe-junto-cleanup-rooms', 'voe-junto-cleanup-anon-users')
  loop
    perform cron.unschedule(v_job.jobid);
  end loop;

  perform cron.schedule(
    'voe-junto-cleanup-rooms',
    '0 4 * * *',
    'select public.cleanup_stale_rooms();'
  );

  perform cron.schedule(
    'voe-junto-cleanup-anon-users',
    '30 4 * * 0',
    'select public.cleanup_stale_anonymous_users();'
  );

  raise notice 'Agendamentos pg_cron configurados com sucesso: voe-junto-cleanup-rooms (diário 04:00 UTC) e voe-junto-cleanup-anon-users (semanal domingo 04:30 UTC).';
end;
$$;
