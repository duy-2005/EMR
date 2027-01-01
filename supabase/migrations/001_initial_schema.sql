-- EMR-HUP Supabase Initial Schema (PostgreSQL)
-- Run this migration in Supabase SQL Editor or via Supabase CLI.

create extension if not exists pgcrypto;

-- 1. User profiles linked to auth.users
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text,
  full_name text not null,
  student_code text,
  class_name text,
  role text not null default 'student'
    check (role in ('student', 'pharmacist', 'lecturer', 'admin')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_profiles_role on public.profiles(role);
create index if not exists idx_profiles_class_name on public.profiles(class_name);

-- Helper for RLS role checks without recursive policy lookups
create or replace function public.current_user_role()
returns text
language sql
stable
security definer
set search_path = public
as $$
  select role from public.profiles where id = auth.uid();
$$;

-- Trigger to auto-create profile on Supabase Auth signup
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  requested_role text;
begin
  requested_role := coalesce(new.raw_user_meta_data ->> 'role', 'student');
  if requested_role not in ('student', 'pharmacist', 'lecturer', 'admin') then
    requested_role := 'student';
  end if;

  insert into public.profiles (id, email, full_name, student_code, class_name, role)
  values (
    new.id,
    new.email,
    coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), split_part(coalesce(new.email, 'user'), '@', 1)),
    nullif(trim(new.raw_user_meta_data ->> 'student_code'), ''),
    nullif(trim(new.raw_user_meta_data ->> 'class_name'), ''),
    requested_role
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- 2. Patients (25 base clinical cases)
create table if not exists public.patients (
  id uuid primary key default gen_random_uuid(),
  case_index integer not null unique,
  code text not null unique,
  name text not null,
  sex text not null,
  age integer not null,
  weight numeric(6,2) not null,
  height numeric(6,2) not null,
  dx text not null,
  allergies text not null default '',
  ward text not null,
  story text not null default '',
  pregnancy_week integer,
  admit_date date not null,
  discharge_date date,
  is_active boolean not null default false,
  history text not null default '',
  prior_meds text not null default '',
  focus_metric text not null default '',
  focus_unit text not null default '',
  clinical_tip text not null default '',
  default_meds jsonb not null default '[]'::jsonb,
  default_labs jsonb not null default '[]'::jsonb,
  default_vital jsonb not null default '[]'::jsonb,
  has_pacs boolean not null default false,
  pacs_finding text,
  pacs_image_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_patients_code on public.patients(code);
create index if not exists idx_patients_ward on public.patients(ward);

-- 3. Clinical timeline frames (4 frames per patient)
create table if not exists public.clinical_frames (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null references public.patients(id) on delete cascade,
  frame_index integer not null check (frame_index between 0 and 20),
  day date not null,
  hours_offset integer not null default 0,
  sample_time text not null,
  reported_time text not null,
  visit_time text not null,
  vital jsonb not null default '[]'::jsonb,
  labs jsonb not null default '[]'::jsonb,
  focus_value numeric(10,3),
  meds jsonb not null default '[]'::jsonb,
  stopped_meds jsonb not null default '[]'::jsonb,
  eval_text text not null default '',
  plan text not null default '',
  unique(patient_id, frame_index)
);

-- 4. Drug classes & pharmacy stock catalog
create table if not exists public.drug_classes (
  class_index integer primary key,
  group_name text not null,
  summary text not null
);

create table if not exists public.drugs_stock (
  stock_index integer primary key,
  service_code text not null,
  brand_name text not null,
  strength text not null default '',
  active_ingredient text not null default '',
  category text not null default '',
  packaging text not null default '',
  warehouse text not null default '',
  class_index integer references public.drug_classes(class_index) on delete set null
);

create index if not exists idx_drugs_stock_warehouse on public.drugs_stock(warehouse);
create index if not exists idx_drugs_stock_category on public.drugs_stock(category);
create index if not exists idx_drugs_stock_service_code on public.drugs_stock(service_code);
create index if not exists idx_drugs_stock_active_ingredient on public.drugs_stock(active_ingredient);

-- 5. Reference metadata (single row JSON snapshot for drugs, UK/US map, labels)
create table if not exists public.app_reference (
  key text primary key,
  value jsonb not null,
  updated_at timestamptz not null default now()
);

-- 6. CDSS rules
create table if not exists public.cdss_rules (
  id uuid primary key default gen_random_uuid(),
  seed_key text unique,
  drug text not null,
  mode integer not null check (mode in (0, 1, 2)),
  level integer not null check (level in (0, 1, 2)),
  note text not null,
  conditions jsonb not null default '[]'::jsonb,
  is_enabled boolean not null default true,
  created_by uuid references public.profiles(id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists idx_cdss_rules_drug on public.cdss_rules(drug);
create index if not exists idx_cdss_rules_enabled on public.cdss_rules(is_enabled);

-- 7. Exercises (1 per patient case)
create table if not exists public.exercises (
  id uuid primary key default gen_random_uuid(),
  patient_id uuid not null unique references public.patients(id) on delete cascade,
  case_index integer not null unique,
  title text not null,
  prompt text not null,
  self_assessment_hint text not null default '',
  demo_drug text,
  source_note text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 8. Per-student isolated practice states
create table if not exists public.student_practice_states (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  patient_id uuid not null references public.patients(id) on delete cascade,
  practice_frame_index integer,
  profile_override jsonb,
  meds jsonb not null default '[]'::jsonb,
  labs jsonb not null default '[]'::jsonb,
  vital jsonb not null default '[]'::jsonb,
  notes jsonb not null default '[]'::jsonb,
  updated_at timestamptz not null default now(),
  unique(user_id, patient_id)
);

-- 9. Exercise submissions (draft -> submitted -> graded)
create table if not exists public.exercise_submissions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  exercise_id uuid not null references public.exercises(id) on delete cascade,
  student_name text not null default '',
  student_code text not null default '',
  answer text not null default '',
  refs text not null default '',
  status text not null default 'draft'
    check (status in ('draft', 'submitted', 'graded')),
  snapshot jsonb,
  score numeric(4,2) check (score is null or (score >= 0 and score <= 10)),
  lecturer_feedback text,
  graded_by uuid references public.profiles(id) on delete set null,
  submitted_at timestamptz,
  graded_at timestamptz,
  updated_at timestamptz not null default now(),
  unique(user_id, exercise_id)
);

create index if not exists idx_submissions_status on public.exercise_submissions(status);
create index if not exists idx_submissions_user on public.exercise_submissions(user_id);

-- 10. CDSS alert audit logs
create table if not exists public.cdss_logs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete set null,
  actor_name text not null default '',
  patient_id uuid references public.patients(id) on delete set null,
  patient_code text not null,
  patient_name text not null,
  ward text not null default '',
  context_snapshot text not null default '',
  order_summary text not null default '',
  rule_snapshot jsonb not null,
  action text not null,
  reason text not null default '',
  created_at timestamptz not null default now()
);

create index if not exists idx_cdss_logs_created_at on public.cdss_logs(created_at desc);
create index if not exists idx_cdss_logs_user on public.cdss_logs(user_id);

-- ============================================================
-- Row Level Security (RLS)
-- ============================================================
alter table public.profiles enable row level security;
alter table public.patients enable row level security;
alter table public.clinical_frames enable row level security;
alter table public.drug_classes enable row level security;
alter table public.drugs_stock enable row level security;
alter table public.app_reference enable row level security;
alter table public.cdss_rules enable row level security;
alter table public.exercises enable row level security;
alter table public.student_practice_states enable row level security;
alter table public.exercise_submissions enable row level security;
alter table public.cdss_logs enable row level security;

-- profiles
drop policy if exists "profiles_select_own_or_staff" on public.profiles;
create policy "profiles_select_own_or_staff" on public.profiles
  for select using (
    id = auth.uid()
    or public.current_user_role() in ('lecturer', 'admin', 'pharmacist')
  );

drop policy if exists "profiles_update_own" on public.profiles;
create policy "profiles_update_own" on public.profiles
  for update using (id = auth.uid())
  with check (id = auth.uid() and role = public.current_user_role());

-- Reference catalogs: authenticated users can read
drop policy if exists "patients_read_authenticated" on public.patients;
create policy "patients_read_authenticated" on public.patients
  for select using (auth.role() = 'authenticated');

drop policy if exists "patients_manage_staff" on public.patients;
create policy "patients_manage_staff" on public.patients
  for all using (public.current_user_role() in ('lecturer', 'admin'))
  with check (public.current_user_role() in ('lecturer', 'admin'));

drop policy if exists "frames_read_authenticated" on public.clinical_frames;
create policy "frames_read_authenticated" on public.clinical_frames
  for select using (auth.role() = 'authenticated');

drop policy if exists "frames_manage_staff" on public.clinical_frames;
create policy "frames_manage_staff" on public.clinical_frames
  for all using (public.current_user_role() in ('lecturer', 'admin'))
  with check (public.current_user_role() in ('lecturer', 'admin'));

drop policy if exists "drug_classes_read_authenticated" on public.drug_classes;
create policy "drug_classes_read_authenticated" on public.drug_classes
  for select using (auth.role() = 'authenticated');

drop policy if exists "drugs_stock_read_authenticated" on public.drugs_stock;
create policy "drugs_stock_read_authenticated" on public.drugs_stock
  for select using (auth.role() = 'authenticated');

drop policy if exists "app_reference_read_authenticated" on public.app_reference;
create policy "app_reference_read_authenticated" on public.app_reference
  for select using (auth.role() = 'authenticated');

-- CDSS rules: read for authenticated; write for pharmacist/lecturer/admin
drop policy if exists "cdss_rules_read_authenticated" on public.cdss_rules;
create policy "cdss_rules_read_authenticated" on public.cdss_rules
  for select using (auth.role() = 'authenticated');

drop policy if exists "cdss_rules_manage_staff" on public.cdss_rules;
create policy "cdss_rules_manage_staff" on public.cdss_rules
  for all using (public.current_user_role() in ('pharmacist', 'lecturer', 'admin'))
  with check (public.current_user_role() in ('pharmacist', 'lecturer', 'admin'));

-- Exercises: hints protected via backend API; allow staff manage directly
drop policy if exists "exercises_read_staff" on public.exercises;
create policy "exercises_read_staff" on public.exercises
  for select using (public.current_user_role() in ('lecturer', 'admin'));

drop policy if exists "exercises_manage_staff" on public.exercises;
create policy "exercises_manage_staff" on public.exercises
  for all using (public.current_user_role() in ('lecturer', 'admin'))
  with check (public.current_user_role() in ('lecturer', 'admin'));

-- Practice states: owner only (lecturer/admin can view)
drop policy if exists "practice_select_own_or_lecturer" on public.student_practice_states;
create policy "practice_select_own_or_lecturer" on public.student_practice_states
  for select using (
    user_id = auth.uid()
    or public.current_user_role() in ('lecturer', 'admin')
  );

drop policy if exists "practice_write_own" on public.student_practice_states;
create policy "practice_write_own" on public.student_practice_states
  for all using (user_id = auth.uid())
  with check (user_id = auth.uid());

-- Submissions: owner reads/writes own; lecturer/admin reads/grades all
drop policy if exists "submissions_select_own_or_lecturer" on public.exercise_submissions;
create policy "submissions_select_own_or_lecturer" on public.exercise_submissions
  for select using (
    user_id = auth.uid()
    or public.current_user_role() in ('lecturer', 'admin')
  );

drop policy if exists "submissions_insert_own" on public.exercise_submissions;
create policy "submissions_insert_own" on public.exercise_submissions
  for insert with check (user_id = auth.uid());

drop policy if exists "submissions_update_own_or_lecturer" on public.exercise_submissions;
create policy "submissions_update_own_or_lecturer" on public.exercise_submissions
  for update using (
    user_id = auth.uid()
    or public.current_user_role() in ('lecturer', 'admin')
  );

-- CDSS logs: owner reads/inserts own; pharmacist/lecturer/admin reads all
drop policy if exists "cdss_logs_select_own_or_staff" on public.cdss_logs;
create policy "cdss_logs_select_own_or_staff" on public.cdss_logs
  for select using (
    user_id = auth.uid()
    or public.current_user_role() in ('pharmacist', 'lecturer', 'admin')
  );

drop policy if exists "cdss_logs_insert_own" on public.cdss_logs;
create policy "cdss_logs_insert_own" on public.cdss_logs
  for insert with check (user_id = auth.uid());

-- Explicit grants for Supabase roles (RLS still enforces row-level access for authenticated)
grant usage on schema public to anon, authenticated, service_role;
grant all privileges on all tables in schema public to service_role;
grant all privileges on all sequences in schema public to service_role;
grant select, insert, update, delete on all tables in schema public to authenticated;
grant usage, select on all sequences in schema public to authenticated;
