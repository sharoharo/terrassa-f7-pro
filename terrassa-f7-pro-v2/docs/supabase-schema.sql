-- Terrassa F7 Pro v2.4 — Esquema opcional Supabase (PostgreSQL + JSONB + RLS)
-- Ejecutar en el SQL Editor de tu proyecto Supabase si activas sincronización en la nube.

create table if not exists public.team_members (
  team_id text not null,
  user_id uuid not null references auth.users(id) on delete cascade,
  role text not null default 'coach',
  created_at timestamptz not null default now(),
  primary key (team_id, user_id)
);

create table if not exists public.players (
  id text primary key,
  team_id text not null,
  payload jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.matches (
  id text primary key,
  team_id text not null,
  is_test boolean not null default false,
  payload jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.playbook (
  id text primary key,
  team_id text not null,
  payload jsonb not null,
  updated_at timestamptz not null default now()
);

create table if not exists public.match_telemetry (
  id text primary key,
  team_id text not null,
  match_id text not null,
  payload jsonb not null,
  created_at timestamptz not null default now()
);

alter table public.team_members enable row level security;
alter table public.players enable row level security;
alter table public.matches enable row level security;
alter table public.playbook enable row level security;
alter table public.match_telemetry enable row level security;

create policy "members_read_own" on public.team_members
  for select using (auth.uid() = user_id);

create policy "team_rw_players" on public.players
  for all using (
    exists (select 1 from public.team_members tm where tm.team_id = players.team_id and tm.user_id = auth.uid())
  ) with check (
    exists (select 1 from public.team_members tm where tm.team_id = players.team_id and tm.user_id = auth.uid())
  );

create policy "team_rw_matches" on public.matches
  for all using (
    exists (select 1 from public.team_members tm where tm.team_id = matches.team_id and tm.user_id = auth.uid())
  ) with check (
    exists (select 1 from public.team_members tm where tm.team_id = matches.team_id and tm.user_id = auth.uid())
  );

create policy "team_rw_playbook" on public.playbook
  for all using (
    exists (select 1 from public.team_members tm where tm.team_id = playbook.team_id and tm.user_id = auth.uid())
  ) with check (
    exists (select 1 from public.team_members tm where tm.team_id = playbook.team_id and tm.user_id = auth.uid())
  );

create policy "team_rw_telemetry" on public.match_telemetry
  for all using (
    exists (select 1 from public.team_members tm where tm.team_id = match_telemetry.team_id and tm.user_id = auth.uid())
  ) with check (
    exists (select 1 from public.team_members tm where tm.team_id = match_telemetry.team_id and tm.user_id = auth.uid())
  );
