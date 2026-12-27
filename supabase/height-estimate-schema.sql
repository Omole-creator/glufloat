-- #51: an estimated height (founder, 2026-12-27). Set when somebody picked
-- Short, Average or Tall in My details because they do not know their height;
-- null when the height is their real one. While it is set, no weight status or
-- BMI is shown to anybody. Own-row RLS and the table's grants already cover a
-- new column. Idempotent.
alter table public.profiles
  add column if not exists height_estimated_at timestamptz;
