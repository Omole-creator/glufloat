-- #48 Blood sugar targets, and the log behind the automatic member emails
-- (founder, 2026-12-23). Run in the Supabase SQL editor. Safe to run twice.

-- A person's own before-meal and after-meal targets, in mg/dL
-- (lib/sugarTargets.ts). Own-row RLS on profiles already covers it.
alter table public.profiles
  add column if not exists sugar_targets jsonb;

-- One row per person per day an automatic email went to them. The primary key
-- is what makes "at most one email a day" true even if the job runs twice.
-- NO automatic email is sent until this table exists. Server only.
create table if not exists public.member_emails (
  user_id uuid not null references auth.users (id) on delete cascade,
  day text not null,
  kind text not null,
  sent_at timestamptz not null default now(),
  primary key (user_id, day)
);

alter table public.member_emails enable row level security;
revoke all on public.member_emails from anon, authenticated;
grant select, insert, update, delete on public.member_emails to service_role;

create index if not exists member_emails_day_idx on public.member_emails (day);
