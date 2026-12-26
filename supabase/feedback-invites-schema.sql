-- #50. Feedback saved inside Glufloat, and invite links opened.
-- Run once in the Supabase SQL editor. Safe to run twice.

-- What people tell us: the feedback box in the app ('feedback'), and the
-- one-tap answers in the "access has ended" email ('ended').
create table if not exists public.member_feedback (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid references auth.users(id) on delete cascade, -- null: they were not signed in
  kind       text not null check (kind in ('feedback', 'ended')),
  reason     text,
  body       text,
  created_at timestamptz not null default now(),
  done_at    timestamptz
);
create index if not exists member_feedback_created_idx on public.member_feedback (created_at desc);

-- One row per phone per inviter, for good. Nothing about the visitor is kept.
create table if not exists public.invite_link_visits (
  id               bigint generated always as identity primary key,
  referrer_user_id uuid not null references auth.users(id) on delete cascade,
  created_at       timestamptz not null default now()
);
create index if not exists invite_link_visits_referrer_idx on public.invite_link_visits (referrer_user_id);

-- Written and read by the server only: no policy, and no grant to the browser.
alter table public.member_feedback    enable row level security;
alter table public.invite_link_visits enable row level security;
grant select, insert, update, delete on public.member_feedback    to service_role;
grant select, insert, update, delete on public.invite_link_visits to service_role;
grant usage, select on sequence public.invite_link_visits_id_seq  to service_role;
