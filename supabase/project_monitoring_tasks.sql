-- Run this SQL in your Supabase Dashboard -> SQL Editor
-- 1) Project Monitoring Tasks table
create table if not exists public.project_monitoring_tasks (
  id text primary key,
  milestone_id text not null,
  title text not null,
  module text not null default 'Dashboard',
  team text not null default 'Frontend',
  pic text not null default 'Tim IT',
  status text not null default 'To Do',
  progress integer not null default 0 check (progress >= 0 and progress <= 100),
  start_date text,
  target_date text not null,
  mockup_path text,
  notes text not null default '',
  updated_at text not null,
  created_at timestamptz not null default now()
);

alter table public.project_monitoring_tasks add column if not exists start_date text;

alter table public.project_monitoring_tasks enable row level security;
drop policy if exists "Allow full access to project_monitoring_tasks" on public.project_monitoring_tasks;
create policy "Allow full access to project_monitoring_tasks"
  on public.project_monitoring_tasks
  for all
  using (true)
  with check (true);

-- 2) Adjustment & Bug Monitoring table
create table if not exists public.project_bugs (
  id text primary key,
  title text not null,
  category text not null default 'Bug',
  milestone_id text not null default 'ms-3',
  module text not null default 'Dashboard',
  severity text not null default 'Medium',
  status text not null default 'Open',
  reporter text not null default 'User',
  pic text not null default 'Tim IT',
  photo_data text,
  notes text not null default '',
  created_at text not null,
  in_progress_at text,
  fixed_at text,
  closed_at text,
  updated_at text not null
);

alter table public.project_bugs add column if not exists category text not null default 'Bug';
alter table public.project_bugs add column if not exists in_progress_at text;
alter table public.project_bugs add column if not exists fixed_at text;
alter table public.project_bugs add column if not exists closed_at text;

alter table public.project_bugs enable row level security;
drop policy if exists "Allow full access to project_bugs" on public.project_bugs;
create policy "Allow full access to project_bugs"
  on public.project_bugs
  for all
  using (true)
  with check (true);

grant usage on schema public to anon, authenticated;
grant select, insert, update, delete on table public.project_monitoring_tasks to anon, authenticated;
grant select, insert, update, delete on table public.project_bugs to anon, authenticated;
