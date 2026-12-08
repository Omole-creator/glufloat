-- #46 Hospital records system (EMR) connection, built 2026-12-08.
--
-- Glufloat's half of a hospital EMR link: a FHIR door (/api/fhir) the
-- hospital's system reads from. Run AFTER hospitals-schema.sql (#22).
--
--   hospital_patients.hospital_number  the number the hospital's own system
--                                      gives this patient, so both match.
--   hospital_patients.emr_share        the patient's own answer: 'yes' or 'no'.
--                                      Null = not asked or not answered yet.
--                                      Nothing is shared unless it is 'yes'.
--   hospital_patients.emr_share_at     when they answered.
--   emr_keys                           one secret key per connection. Only the
--                                      key's SHA-256 is stored; the key itself
--                                      is shown once, when it is made.
--   emr_access_log                     every read through the door: which key,
--                                      which patient, what, when.
--
-- Both tables are read and written only by the server (service role). RLS is
-- on with no policies, so the browser can never see a key or the log.

alter table public.hospital_patients add column if not exists hospital_number text;
alter table public.hospital_patients add column if not exists emr_share text
  check (emr_share in ('yes', 'no'));
alter table public.hospital_patients add column if not exists emr_share_at timestamptz;

create index if not exists hospital_patients_hospital_number
  on public.hospital_patients (hospital_id, hospital_number);

create table if not exists public.emr_keys (
  id            uuid primary key default gen_random_uuid(),
  hospital_id   uuid not null references public.hospitals (id) on delete cascade,
  name          text not null,                 -- e.g. "Eko Hospital test system"
  key_hash      text not null unique,          -- sha256 hex of the key
  key_hint      text not null,                 -- last 4 letters, to tell keys apart
  created_at    timestamptz not null default now(),
  revoked_at    timestamptz,
  last_used_at  timestamptz
);
create index if not exists emr_keys_hospital on public.emr_keys (hospital_id);

create table if not exists public.emr_access_log (
  id              bigint generated always as identity primary key,
  key_id          uuid references public.emr_keys (id) on delete set null,
  hospital_id     uuid references public.hospitals (id) on delete cascade,
  patient_row_id  uuid,                        -- hospital_patients.id, if one patient
  resource        text not null,               -- e.g. "Patient/$everything"
  status          int not null,
  at              timestamptz not null default now()
);
create index if not exists emr_access_log_hospital on public.emr_access_log (hospital_id, at desc);

alter table public.emr_keys enable row level security;
alter table public.emr_access_log enable row level security;

-- Server only (no anon, no authenticated: the browser never reads these).
grant select, insert, update, delete on public.emr_keys to service_role;
grant select, insert, update, delete on public.emr_access_log to service_role;
grant usage, select on sequence public.emr_access_log_id_seq to service_role;
