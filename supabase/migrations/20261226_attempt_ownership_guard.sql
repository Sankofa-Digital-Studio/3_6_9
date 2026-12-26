-- Additive attempt-ownership integrity guard for reasoning_events.
-- Safe to review and apply separately once target Supabase environment is confirmed.
-- NOT applied automatically.

do $$
begin
  if not exists (
    select 1
    from pg_constraint
    where conname = 'step_attempts_id_student_code_key'
      and conrelid = 'public.step_attempts'::regclass
  ) then
    alter table public.step_attempts
      add constraint step_attempts_id_student_code_key unique (id, student_code);
  end if;
end $$;

-- Enforce that any direct client INSERT with non-null attempt_id references an attempt owned
-- by the authenticated JWT student_code (service-role writes are also guarded in API handler).
drop policy if exists "reasoning_events_insert_own" on public.reasoning_events;
create policy "reasoning_events_insert_own"
on public.reasoning_events
for insert
with check (
  student_code = (current_setting('request.jwt.claims', true)::jsonb ->> 'student_code')
  and (
    attempt_id is null
    or exists (
      select 1
      from public.step_attempts sa
      where sa.id = reasoning_events.attempt_id
        and sa.student_code = reasoning_events.student_code
        and sa.paper_id = reasoning_events.paper_id
        and sa.topic_id = reasoning_events.topic_id
        and sa.question_id = reasoning_events.question_id
    )
  )
);
