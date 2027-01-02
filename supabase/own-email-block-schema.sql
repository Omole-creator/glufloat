-- #53. Nobody can open an account with one of our own @glufloat.com addresses,
-- or change theirs to one. Accounts that already exist are not touched.
-- Safe to run more than once.

create or replace function public.refuse_own_address()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  -- Everybody else leaves here at once.
  if coalesce(lower(trim(new.email)), '') not like '%@glufloat.com' then
    return new;
  end if;
  if tg_op = 'UPDATE' and lower(trim(new.email)) is not distinct from lower(trim(old.email)) then
    return new;
  end if;
  -- Our own scripts open this for two minutes (server only, app_settings).
  if exists (
    select 1 from public.app_settings
    where key = 'own_accounts_open' and (value->>'until')::timestamptz > now()
  ) then
    return new;
  end if;
  raise exception 'Please use your own email address.';
end;
$$;

drop trigger if exists refuse_own_address on auth.users;
create trigger refuse_own_address
  before insert or update of email on auth.users
  for each row execute function public.refuse_own_address();

-- A person may edit their own profile row, so the copy of the email is held too.
drop trigger if exists refuse_own_address on public.profiles;
create trigger refuse_own_address
  before insert or update of email on public.profiles
  for each row execute function public.refuse_own_address();
