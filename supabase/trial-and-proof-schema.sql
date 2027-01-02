-- #54 (founder, 2027-01-02). Safe to run more than once.
--
-- 1. The free trial can be started once. A person may edit their own profile
--    row, so without this they could move their own start date and get a new
--    free week for ever. Our server and the sign-up step are not affected.
create or replace function public.keep_trial_start()
returns trigger
language plpgsql
set search_path = public
as $$
begin
  if current_user not in ('authenticated', 'anon') then
    return new;
  end if;
  if tg_op = 'UPDATE' and old.trial_start is not null then
    new.trial_start := old.trial_start;
  elsif new.trial_start is not null then
    new.trial_start := now();
  end if;
  return new;
end;
$$;

drop trigger if exists keep_trial_start on public.profiles;
create trigger keep_trial_start
  before insert or update on public.profiles
  for each row execute function public.keep_trial_start();

-- 2. Proof that a member owns their email, asked before a reward is sent.
--    Server only: no policy, and no grant to the browser.
create table if not exists public.email_proofs (
  user_id     uuid primary key references auth.users(id) on delete cascade,
  email       text not null,
  code_hash   text,
  expires_at  timestamptz,
  tries       integer not null default 0,
  sent_at     timestamptz,
  sends       integer not null default 0,
  verified_at timestamptz
);
alter table public.email_proofs enable row level security;
revoke all on public.email_proofs from anon, authenticated;
grant select, insert, update, delete on public.email_proofs to service_role;
