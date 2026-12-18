-- #47 The meals a person CHOSE for a day ("Choose this meal" on the blue card,
-- shown in the "Planned meals" tab), kept on the account so every phone shows
-- the same plan (founder, 2026-12-18). One row per person, day and meal.
-- `day` is the Nigerian calendar day (WAT, YYYY-MM-DD), the same key the app
-- uses. `plate_index` is the blue-card plate; `swap` is the one food they
-- changed on it, if any. Run in the Supabase SQL editor. Safe to run twice.

create table if not exists public.planned_meals (
  user_id uuid not null references auth.users (id) on delete cascade,
  day text not null,
  meal text not null check (meal in ('breakfast', 'lunch', 'dinner')),
  plate_index integer not null,
  food_ids text[] not null default '{}',
  swap jsonb,
  chosen_at timestamptz not null default now(),
  primary key (user_id, day, meal)
);

alter table public.planned_meals enable row level security;

drop policy if exists "own planned meals read" on public.planned_meals;
create policy "own planned meals read" on public.planned_meals
  for select using (auth.uid() = user_id);
drop policy if exists "own planned meals write" on public.planned_meals;
create policy "own planned meals write" on public.planned_meals
  for insert with check (auth.uid() = user_id);
drop policy if exists "own planned meals change" on public.planned_meals;
create policy "own planned meals change" on public.planned_meals
  for update using (auth.uid() = user_id) with check (auth.uid() = user_id);
drop policy if exists "own planned meals remove" on public.planned_meals;
create policy "own planned meals remove" on public.planned_meals
  for delete using (auth.uid() = user_id);

grant select, insert, update, delete on public.planned_meals to authenticated;
grant select, insert, update, delete on public.planned_meals to service_role;

create index if not exists planned_meals_day_idx on public.planned_meals (day);
