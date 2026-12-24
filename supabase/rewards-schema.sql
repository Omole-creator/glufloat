-- Points, levels and rewards (founder, 2026-12-24). Rules: lib/points.ts.
-- Run in the Supabase SQL editor (supabase/SETUP.md, #49). Safe to run twice.
--
-- Points are never stored: the server works them out from saved meals, sugar
-- tests, taps and invited friends. These tables hold only what cannot be worked
-- out. All of them are written ONLY by the server (service-role key), so nobody
-- can give themselves a prize.
--
-- Running this changes nothing for members. The rewards start switched OFF; turn
-- them on from Admin > Rewards.

-- One phone earns for one account: the first account seen on a phone keeps it.
create table if not exists public.reward_devices (
  device_id  text primary key,
  user_id    uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
create index if not exists reward_devices_user_idx on public.reward_devices (user_id);

-- "Hide me from this list" on the leaderboard.
create table if not exists public.reward_prefs (
  user_id    uuid primary key references auth.users(id) on delete cascade,
  hidden     boolean not null default false,
  updated_at timestamptz not null default now()
);

-- A prize somebody has won, waiting for Glufloat to approve and send it.
create table if not exists public.reward_claims (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid references auth.users(id) on delete set null,
  kind         text not null check (kind in ('cash', 'first_place')),
  period       text not null,              -- cash: first day of their 30 days. first_place: YYYY-MM
  prize        text not null check (prize in ('cash', 'meter', 'free_month')),
  points       integer not null,
  breakdown    jsonb,                      -- where the points came from
  amount_kobo  integer not null default 0,
  choice       text check (choice in ('meter', 'strips')),
  delivery     jsonb,                      -- phone and address for a meter or strips
  status       text not null default 'waiting' check (status in ('waiting', 'paid', 'refused')),
  reason       text,                       -- shown to the person when refused
  paid_account text,                       -- the account the cash went to
  created_at   timestamptz not null default now(),
  decided_at   timestamptz,
  unique (user_id, kind, period)
);

-- Whether a hospital's patients can win prizes. Off until switched on by hand in
-- Admin (the default was true when this first ran; every place that makes a
-- hospital writes false itself, and existing rows were set to false).
alter table public.hospitals add column if not exists rewards_cash boolean not null default false;

alter table public.reward_devices enable row level security;
alter table public.reward_prefs   enable row level security;
alter table public.reward_claims  enable row level security;

grant all on public.reward_devices to service_role;
grant all on public.reward_prefs   to service_role;
grant all on public.reward_claims  to service_role;

insert into public.app_settings (key, value) values ('rewards', '{"on": false, "start": null}'::jsonb)
on conflict (key) do nothing;
