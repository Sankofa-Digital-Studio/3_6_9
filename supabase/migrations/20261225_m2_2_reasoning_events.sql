-- M2.2: Step-level reasoning events and learner evidence (#19)
-- Idempotent migration safe to apply on databases with existing step_attempts.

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

alter table public.reasoning_events enable row level security;

-- Students can append and read only their own reasoning events.
-- No UPDATE/DELETE policy for students so raw learner evidence remains immutable.
drop policy if exists "reasoning_events_insert_own" on public.reasoning_events;
create policy "reasoning_events_insert_own"
on public.reasoning_events
for insert
with check (student_code = (current_setting('request.jwt.claims', true)::jsonb ->> 'student_code'));

drop policy if exists "reasoning_events_read_own" on public.reasoning_events;
create policy "reasoning_events_read_own"
on public.reasoning_events
for select
using (student_code = (current_setting('request.jwt.claims', true)::jsonb ->> 'student_code'));
