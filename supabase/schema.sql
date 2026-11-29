-- Kurdish AI Office ULTRA: user-owned application data
-- Apply only after the dedicated Supabase project is ACTIVE_HEALTHY.
-- All exposed tables enable RLS. No service_role key belongs in the browser.

create extension if not exists pgcrypto;

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  display_name text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  title text not null default 'گفتوگۆی نوێ',
  agent_id text not null default 'personal'
    check (agent_id in ('ceo','news','gold','voice','strategy','marketing','video','research','social','automation','documents','personal')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  role text not null check (role in ('user','assistant')),
  agent_id text not null default 'personal'
    check (agent_id in ('ceo','news','gold','voice','strategy','marketing','video','research','social','automation','documents','personal')),
  content text not null check (length(content) <= 20000),
  created_at timestamptz not null default now()
);

create table if not exists public.agent_preferences (
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  agent_id text not null
    check (agent_id in ('ceo','news','gold','voice','strategy','marketing','video','research','social','automation','documents','personal')),
  enabled boolean not null default true,
  updated_at timestamptz not null default now(),
  primary key (user_id, agent_id)
);

create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  title text not null check (length(title) <= 240),
  description text not null default '',
  status text not null default 'todo' check (status in ('todo','in_progress','done','cancelled')),
  due_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.documents (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  name text not null check (length(name) <= 240),
  mime_type text,
  storage_path text,
  status text not null default 'draft' check (status in ('draft','processing','ready','failed')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists conversations_user_updated_idx
  on public.conversations(user_id, updated_at desc);
create index if not exists messages_conversation_created_idx
  on public.messages(conversation_id, created_at);
create index if not exists tasks_user_status_due_idx
  on public.tasks(user_id, status, due_at);
create index if not exists documents_user_created_idx
  on public.documents(user_id, created_at desc);

create or replace function public.set_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at before update on public.profiles
for each row execute function public.set_updated_at();

drop trigger if exists conversations_set_updated_at on public.conversations;
create trigger conversations_set_updated_at before update on public.conversations
for each row execute function public.set_updated_at();

drop trigger if exists agent_preferences_set_updated_at on public.agent_preferences;
create trigger agent_preferences_set_updated_at before update on public.agent_preferences
for each row execute function public.set_updated_at();

drop trigger if exists tasks_set_updated_at on public.tasks;
create trigger tasks_set_updated_at before update on public.tasks
for each row execute function public.set_updated_at();

drop trigger if exists documents_set_updated_at on public.documents;
create trigger documents_set_updated_at before update on public.documents
for each row execute function public.set_updated_at();

alter table public.profiles enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;
alter table public.agent_preferences enable row level security;
alter table public.tasks enable row level security;
alter table public.documents enable row level security;

grant select, insert, update, delete on public.profiles to authenticated;
grant select, insert, update, delete on public.conversations to authenticated;
grant select, insert, update, delete on public.messages to authenticated;
grant select, insert, update, delete on public.agent_preferences to authenticated;
grant select, insert, update, delete on public.tasks to authenticated;
grant select, insert, update, delete on public.documents to authenticated;

drop policy if exists "profiles_owner_all" on public.profiles;
create policy "profiles_owner_all" on public.profiles
for all to authenticated
using (id = (select auth.uid()))
with check (id = (select auth.uid()));

drop policy if exists "conversations_owner_all" on public.conversations;
create policy "conversations_owner_all" on public.conversations
for all to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

drop policy if exists "messages_owner_all" on public.messages;
create policy "messages_owner_all" on public.messages
for all to authenticated
using (
  user_id = (select auth.uid())
  and exists (
    select 1 from public.conversations c
    where c.id = conversation_id and c.user_id = (select auth.uid())
  )
)
with check (
  user_id = (select auth.uid())
  and exists (
    select 1 from public.conversations c
    where c.id = conversation_id and c.user_id = (select auth.uid())
  )
);

drop policy if exists "agent_preferences_owner_all" on public.agent_preferences;
create policy "agent_preferences_owner_all" on public.agent_preferences
for all to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

drop policy if exists "tasks_owner_all" on public.tasks;
create policy "tasks_owner_all" on public.tasks
for all to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));

drop policy if exists "documents_owner_all" on public.documents;
create policy "documents_owner_all" on public.documents
for all to authenticated
using (user_id = (select auth.uid()))
with check (user_id = (select auth.uid()));
