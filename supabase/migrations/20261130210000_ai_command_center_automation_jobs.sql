create table if not exists public.automation_jobs (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  title text not null check (length(title) between 1 and 240),
  content text not null check (length(content) between 1 and 4096),
  publish_mode text not null default 'approval'
    check (publish_mode in ('auto', 'approval')),
  status text not null default 'awaiting_approval'
    check (status in ('awaiting_approval', 'scheduled', 'sent', 'cancelled', 'failed')),
  scheduled_at timestamptz not null,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  last_error text
);
create index if not exists automation_jobs_due_idx
  on public.automation_jobs(status, scheduled_at)
  where status = 'scheduled';
create index if not exists automation_jobs_user_created_idx
  on public.automation_jobs(user_id, created_at desc);
alter table public.automation_jobs enable row level security;
grant select, insert, update, delete on public.automation_jobs to authenticated;
drop policy if exists "automation_jobs_owner_all" on public.automation_jobs;
create policy "automation_jobs_owner_all" on public.automation_jobs
for all to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));
