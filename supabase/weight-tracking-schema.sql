-- #52. An estimated weight, blog box clicks, and where people stop signing up
-- (founder, 2026-12-28). Run once in the Supabase SQL editor. Safe to run twice.

-- 1. Set when somebody picked Slim, Average, Big or Very big in My details
-- because they do not know their weight; null when it is their real one. While
-- it is set, no weight status or BMI is shown to anybody.
alter table public.profiles
  add column if not exists weight_estimated_at timestamptz;

-- 2. The "Show me the meals" box in the middle of a post. The old rule refused
-- it, so no click on the box was ever kept.
alter table public.post_events drop constraint if exists post_events_event_check;
alter table public.post_events
  add constraint post_events_event_check check (event in ('view', 'read', 'cta', 'cta_mid'));

-- 3. Sign-up steps, before there is an account. The visitor is the same random
-- number the blog uses (lib/attribution.ts): no name, no email, nothing typed.
create table if not exists public.site_events (
  id         bigint generated always as identity primary key,
  event      text not null,
  place      text not null default '',
  visitor    text not null,
  created_at timestamptz not null default now()
);
create index if not exists site_events_created_idx on public.site_events (created_at desc);

-- Written and read by the server only: no policy, and no grant to the browser.
alter table public.site_events enable row level security;
grant select, insert, update, delete on public.site_events to service_role;
grant usage, select on sequence public.site_events_id_seq to service_role;
