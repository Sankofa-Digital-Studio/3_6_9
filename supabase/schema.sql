-- Supabase schema + RLS scaffold for NSC Wizard
-- Run in Supabase SQL editor (Database > SQL Editor)

-- Enable extensions
create extension if not exists "uuid-ossp";

-- =========================
-- Core tables
-- =========================

create table if not exists public.students (
  id uuid primary key default uuid_generate_v4(),
  student_code text unique not null,
  display_name text not null,
  created_at timestamptz default now()
);

create table if not exists public.cycles (
  id uuid primary key default uuid_generate_v4(),
  cycle_id text unique not null,
  name text not null,
  created_at timestamptz default now()
);

create table if not exists public.topics (
  id uuid primary key default uuid_generate_v4(),
  topic_id text unique not null,
  title text not null,
  created_at timestamptz default now()
);

create table if not exists public.questions (
  id uuid primary key default uuid_generate_v4(),
  topic_id uuid references public.topics(id) on delete cascade,
  question_code text not null,
  prompt text not null,
  step_order jsonb not null,
  answer text,
  created_at timestamptz default now()
);

-- =========================
-- Feedback + analysis
-- =========================

create table if not exists public.feedback (
  id uuid primary key default uuid_generate_v4(),
  student_code text not null,
  cycle_id text,
  topic_id text,
  question_id text,
  title text,
  intro text,
  did_right_html text,
  hesitated_html text,
  why_html text,
  source_label text,
  source_file text,
  visible boolean default true,
  created_at timestamptz default now()
);

create table if not exists public.analysis (
  id uuid primary key default uuid_generate_v4(),
  student_code text not null,
  cycle_id text,
  question_id text,
  analysis text,
  score numeric,
  tags jsonb,
  visible boolean default true,
  created_at timestamptz default now()
);

-- =========================
-- Submissions + attendance
-- =========================

create table if not exists public.submissions (
  id uuid primary key default uuid_generate_v4(),
  student_code text not null,
  cycle_id text,
  topic_id text,
  question_id text,
  order_submitted jsonb,
  correct boolean,
  confidence_before int,
  confidence_after int,
  created_at timestamptz default now()
);

create table if not exists public.attendance_sessions (
  id uuid primary key default uuid_generate_v4(),
  session_date date not null,
  code text not null,
  created_at timestamptz default now()
);

create unique index if not exists attendance_sessions_session_date_idx
on public.attendance_sessions(session_date);

create table if not exists public.attendance_marks (
  id uuid primary key default uuid_generate_v4(),
  session_date date not null,
  student_code text not null,
  status text not null check (status in ('present','late','absent')),
  note text,
  created_at timestamptz default now()
);

create table if not exists public.learning_progress (
  id uuid primary key default uuid_generate_v4(),
  student_code text not null,
  task_id text not null,
  topic_id text,
  status text not null default 'in_progress' check (status in ('not_started','in_progress','completed','review')),
  score numeric,
  note text,
  updated_at timestamptz default now(),
  created_at timestamptz default now()
);

create unique index if not exists learning_progress_student_task_idx
on public.learning_progress(student_code, task_id);

create table if not exists public.student_comfort (
  id uuid primary key default uuid_generate_v4(),
  student_code text not null,
  topic_id text not null,
  paper_id text,
  comfortable boolean default false,
  confidence int,
  note text,
  updated_at timestamptz default now(),
  created_at timestamptz default now()
);

create unique index if not exists student_comfort_student_topic_idx
on public.student_comfort(student_code, topic_id);

create table if not exists public.step_attempts (
  id uuid primary key default uuid_generate_v4(),
  student_code text not null,
  paper_id text not null,
  topic_id text not null,
  question_id text not null,
  selected_steps jsonb not null,
  expected_steps jsonb,
  score numeric,
  passed boolean default false,
  mode text not null default 'practice' check (mode in ('practice','timed')),
  test_level text not null default 'level4' check (test_level in ('level4','level5')),
  duration_sec int default 0,
  feedback jsonb,
  created_at timestamptz default now()
);

create index if not exists step_attempts_student_created_idx
on public.step_attempts(student_code, created_at desc);

create table if not exists public.reasoning_events (
  id uuid primary key default uuid_generate_v4(),
  student_code text not null,
  attempt_id uuid references public.step_attempts(id) on delete set null,
  paper_id text not null,
  topic_id text not null,
  question_id text not null,
  step_index int not null check (step_index >= 0),
  sequence_order int not null default 0 check (sequence_order >= 0),
  observed_action text not null,
  normalized_action text,
  correctness text not null default 'unknown' check (correctness in ('correct','partial','incorrect','unknown')),
  confidence numeric check (confidence is null or (confidence >= 0 and confidence <= 100)),
  hint_used boolean not null default false,
  support_level text not null default 'none' check (support_level in ('none','hint','scaffold','worked_example','lecturer')),
  source_modality text not null default 'step_lab' check (source_modality in ('step_lab','typed_math','photo_ocr','voice','lecturer_review','import')),
  raw_evidence jsonb not null default '{}'::jsonb,
  inferred_diagnosis jsonb,
  occurred_at timestamptz not null default now(),
  created_at timestamptz not null default now()
);

create index if not exists reasoning_events_student_occurred_idx
on public.reasoning_events(student_code, occurred_at desc);

create index if not exists reasoning_events_attempt_order_idx
on public.reasoning_events(attempt_id, step_index asc, sequence_order asc);

create index if not exists reasoning_events_topic_question_idx
on public.reasoning_events(topic_id, question_id);

-- Allow upserts for a given day+student (used by /api/attendance-session).
create unique index if not exists attendance_marks_session_date_student_code_idx
on public.attendance_marks(session_date, student_code);

-- Safe evolution if you already created the table without the note column.
alter table public.attendance_marks
add column if not exists note text;

-- =========================
-- Feedback sources + archive
-- =========================

create table if not exists public.feedback_sources (
  id uuid primary key default uuid_generate_v4(),
  label text not null,
  file text not null,
  created_at timestamptz default now()
);

create table if not exists public.feedback_archive (
  id uuid primary key default uuid_generate_v4(),
  student_code text not null,
  title text,
  intro text,
  did_right_html text,
  hesitated_html text,
  why_html text,
  source_label text,
  source_file text,
  created_at timestamptz default now()
);

create table if not exists public.error_logs (
  id uuid primary key default uuid_generate_v4(),
  student_code text,
  title text,
  detail text,
  context text,
  stack text,
  url text,
  created_at timestamptz default now()
);

-- =========================
-- Attendance code rotation
-- =========================

-- Generates a new code and upserts today's session
create or replace function public.rotate_attendance_code()
returns text
language plpgsql
security definer
as $$
declare
  today date := current_date;
  new_code text := upper(substr(md5(gen_random_uuid()::text), 1, 6));
begin
  insert into public.attendance_sessions (session_date, code)
  values (today, new_code)
  on conflict (session_date)
  do update set code = excluded.code;

  return new_code;
end;
$$;

-- Optional: run daily via Supabase Scheduled Functions/cron

-- =========================
-- RLS
-- =========================

alter table public.students enable row level security;
alter table public.cycles enable row level security;
alter table public.topics enable row level security;
alter table public.questions enable row level security;
alter table public.feedback enable row level security;
alter table public.analysis enable row level security;
alter table public.submissions enable row level security;
alter table public.learning_progress enable row level security;
alter table public.student_comfort enable row level security;
alter table public.step_attempts enable row level security;
alter table public.reasoning_events enable row level security;
alter table public.attendance_sessions enable row level security;
alter table public.attendance_marks enable row level security;
alter table public.feedback_sources enable row level security;
alter table public.feedback_archive enable row level security;
alter table public.error_logs enable row level security;

-- NOTE:
-- This scaffold expects a custom JWT claim: {"student_code": "..."} for student-side access.
-- Configure this in Supabase Auth or use a backend to mint JWTs with the claim.
-- Service role bypasses RLS.

-- Students (read-only for own code)
create policy "students_read_own"
on public.students
for select
using (student_code = (current_setting('request.jwt.claims', true)::jsonb ->> 'student_code'));

-- Feedback + analysis: read only visible + own code
create policy "feedback_read_visible_own"
on public.feedback
for select
using (
  visible = true
  and student_code = (current_setting('request.jwt.claims', true)::jsonb ->> 'student_code')
);

create policy "analysis_read_visible_own"
on public.analysis
for select
using (
  visible = true
  and student_code = (current_setting('request.jwt.claims', true)::jsonb ->> 'student_code')
);

-- Submissions: student can insert + read own
create policy "submissions_insert_own"
on public.submissions
for insert
with check (student_code = (current_setting('request.jwt.claims', true)::jsonb ->> 'student_code'));

create policy "submissions_read_own"
on public.submissions
for select
using (student_code = (current_setting('request.jwt.claims', true)::jsonb ->> 'student_code'));

create policy "learning_progress_insert_own"
on public.learning_progress
for insert
with check (student_code = (current_setting('request.jwt.claims', true)::jsonb ->> 'student_code'));

create policy "learning_progress_update_own"
on public.learning_progress
for update
using (student_code = (current_setting('request.jwt.claims', true)::jsonb ->> 'student_code'))
with check (student_code = (current_setting('request.jwt.claims', true)::jsonb ->> 'student_code'));

create policy "learning_progress_read_own"
on public.learning_progress
for select
using (student_code = (current_setting('request.jwt.claims', true)::jsonb ->> 'student_code'));

create policy "student_comfort_insert_own"
on public.student_comfort
for insert
with check (student_code = (current_setting('request.jwt.claims', true)::jsonb ->> 'student_code'));

create policy "student_comfort_update_own"
on public.student_comfort
for update
using (student_code = (current_setting('request.jwt.claims', true)::jsonb ->> 'student_code'))
with check (student_code = (current_setting('request.jwt.claims', true)::jsonb ->> 'student_code'));

create policy "student_comfort_read_own"
on public.student_comfort
for select
using (student_code = (current_setting('request.jwt.claims', true)::jsonb ->> 'student_code'));

create policy "step_attempts_insert_own"
on public.step_attempts
for insert
with check (student_code = (current_setting('request.jwt.claims', true)::jsonb ->> 'student_code'));

create policy "step_attempts_read_own"
on public.step_attempts
for select
using (student_code = (current_setting('request.jwt.claims', true)::jsonb ->> 'student_code'));

-- Reasoning events: append-only for students (no student UPDATE/DELETE policy so raw evidence stays immutable).
create policy "reasoning_events_insert_own"
on public.reasoning_events
for insert
with check (student_code = (current_setting('request.jwt.claims', true)::jsonb ->> 'student_code'));

create policy "reasoning_events_read_own"
on public.reasoning_events
for select
using (student_code = (current_setting('request.jwt.claims', true)::jsonb ->> 'student_code'));

-- Attendance: student can mark own for a date (insert)
create policy "attendance_mark_own"
on public.attendance_marks
for insert
with check (student_code = (current_setting('request.jwt.claims', true)::jsonb ->> 'student_code'));

create policy "attendance_read_own"
on public.attendance_marks
for select
using (student_code = (current_setting('request.jwt.claims', true)::jsonb ->> 'student_code'));

-- feedback_sources: read for all (public), write only via service role
create policy "feedback_sources_read_all"
on public.feedback_sources
for select
using (true);

-- feedback_archive: read only own (requires student_code claim)
create policy "feedback_archive_read_own"
on public.feedback_archive
for select
using (student_code = (current_setting('request.jwt.claims', true)::jsonb ->> 'student_code'));

-- Lecturer/admin policies should be done with service role or separate JWT with role claim.
