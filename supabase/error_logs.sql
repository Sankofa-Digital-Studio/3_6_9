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

alter table public.error_logs enable row level security;
