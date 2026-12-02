-- Invite a friend, paid in money (founder, 2026-12-02). Replaces the 5 free
-- days: when a friend someone invited pays for the first time, the inviter
-- earns 30% of that plan's MONTHLY price, once. It is paid to their bank once
-- it is 14 days old and they have N1,000 or more ready. Rules: lib/inviteEarnings.ts.
--
-- Run in the Supabase SQL editor (supabase/SETUP.md §1, row 45), after
-- referral-schema.sql. Safe to run twice. Until it runs, the app keeps giving
-- the old 5 free days, so nothing breaks.
--
-- Both tables are written ONLY by the server (service-role key). A person can
-- read their own rows and nothing else.
create table if not exists public.invite_earnings (
  id                bigserial primary key,
  -- One earning per invited person, ever. Set null (not deleted) if either
  -- account is deleted, so the money record stays.
  referred_user_id  uuid unique references auth.users(id) on delete set null,
  referrer_user_id  uuid references auth.users(id) on delete set null,
  payment_reference text not null unique,
  paid_amount_kobo  integer not null,   -- what the friend paid
  amount_kobo       integer not null,   -- what the inviter earns
  created_at        timestamptz not null default now(),
  paid_at           timestamptz,        -- when Glufloat sent it
  paid_by           text
);
create index if not exists invite_earnings_referrer_idx on public.invite_earnings (referrer_user_id);

-- Where a member is paid. They type it themselves; Paystack reads the name on
-- the account before it is saved.
create table if not exists public.user_bank_accounts (
  user_id        uuid primary key references auth.users(id) on delete cascade,
  bank_name      text not null,
  bank_code      text not null,
  account_number text not null,
  account_name   text not null,
  updated_at     timestamptz not null default now()
);

alter table public.invite_earnings    enable row level security;
alter table public.user_bank_accounts enable row level security;

drop policy if exists "own invite earnings" on public.invite_earnings;
create policy "own invite earnings" on public.invite_earnings for select using (auth.uid() = referrer_user_id);

drop policy if exists "own bank account" on public.user_bank_accounts;
create policy "own bank account" on public.user_bank_accounts for select using (auth.uid() = user_id);

-- Explicit grants (Supabase no longer grants new public tables by default).
grant select on public.invite_earnings    to authenticated;
grant select on public.user_bank_accounts to authenticated;
grant all on public.invite_earnings    to service_role;
grant all on public.user_bank_accounts to service_role;
grant usage, select on sequence public.invite_earnings_id_seq to service_role;










