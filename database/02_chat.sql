-- ============================================================
-- Staff Hub · 02_chat.sql
-- Conversations (announcements, departments, groups, direct),
-- members, messages, and "seen by"
-- Run after 01_core.sql: SQL Editor → New query → paste → Run
-- ============================================================

-- ---------- 1. Conversation types ----------
-- announcement : all staff read, only managers post
-- department   : one per department, its staff are members
-- group        : project groups across departments
-- direct       : a private chat between two people
create type public.conversation_type as enum ('announcement', 'department', 'group', 'direct');


-- ---------- 2. Conversations ----------
create table public.conversations (
  id            uuid primary key default gen_random_uuid(),
  type          public.conversation_type not null,
  name          text,                                   -- empty for direct chats
  description   text,
  department_id uuid references public.departments (id) on delete cascade,
  call_room     text not null default 'staffhub-' || replace(gen_random_uuid()::text, '-', ''),
  created_by    uuid references public.profiles (id) on delete set null,
  created_at    timestamptz not null default now(),
  -- a department chat must point to its department
  constraint department_chat_has_department
    check (type <> 'department' or department_id is not null)
);

-- only one chat per department
create unique index one_chat_per_department
  on public.conversations (department_id) where type = 'department';


-- ---------- 3. Members ----------
create table public.conversation_members (
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  user_id         uuid not null references public.profiles (id) on delete cascade,
  is_admin        boolean not null default false,       -- can add/remove members
  last_read_at    timestamptz,                          -- for unread counts
  joined_at       timestamptz not null default now(),
  primary key (conversation_id, user_id)
);

create index on public.conversation_members (user_id);


-- ---------- 4. Messages ----------
create table public.messages (
  id              uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  sender_id       uuid references public.profiles (id) on delete set null,
  body            text not null default '',
  file_id         uuid,                                 -- linked to files in 03_files.sql
  created_at      timestamptz not null default now(),
  edited_at       timestamptz,
  deleted_at      timestamptz                           -- "deleted" messages are hidden, not erased
);

create index on public.messages (conversation_id, created_at desc);


-- ---------- 5. "Seen by" (read receipts) ----------
create table public.message_reads (
  message_id uuid not null references public.messages (id) on delete cascade,
  user_id    uuid not null references public.profiles (id) on delete cascade,
  read_at    timestamptz not null default now(),
  primary key (message_id, user_id)
);


-- ---------- 6. Helper functions ----------
-- Is the signed-in user a member of this conversation?
create or replace function public.is_member(conv uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.conversation_members
    where conversation_id = conv and user_id = auth.uid()
  )
$$;

-- Can the signed-in user see this conversation?
-- (announcements: every staff member; others: members only)
create or replace function public.can_see_conversation(conv uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.conversations c
    where c.id = conv
      and (c.type = 'announcement' or public.is_member(c.id))
  ) and public.my_role() is not null
$$;

-- Can the signed-in user post in this conversation?
-- (announcements: managers only; others: members)
create or replace function public.can_post(conv uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.conversations c
    where c.id = conv
      and case when c.type = 'announcement'
               then public.is_manager()
               else public.is_member(c.id) end
  )
$$;

-- Can the signed-in user manage this conversation's members?
create or replace function public.can_manage_conversation(conv uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select public.is_admin()
      or exists (select 1 from public.conversations
                 where id = conv and created_by = auth.uid())
      or exists (select 1 from public.conversation_members
                 where conversation_id = conv and user_id = auth.uid() and is_admin)
$$;

-- How many people have seen a message ("Seen by 14")
create or replace function public.seen_count(msg uuid)
returns int
language sql stable security definer set search_path = ''
as $$
  select count(*)::int from public.message_reads where message_id = msg
$$;


-- ---------- 7. Automatic memberships ----------
-- The creator of a group or direct chat joins it as its admin
create or replace function public.add_creator_as_member()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.created_by is not null and new.type in ('group', 'direct') then
    insert into public.conversation_members (conversation_id, user_id, is_admin)
    values (new.id, new.created_by, true)
    on conflict do nothing;
  end if;
  return new;
end;
$$;

create trigger add_creator_as_member
  after insert on public.conversations
  for each row execute function public.add_creator_as_member();

-- A new department chat gets all of that department's staff
create or replace function public.fill_department_chat()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.type = 'department' then
    insert into public.conversation_members (conversation_id, user_id)
    select new.id, p.id from public.profiles p
    where p.department_id = new.department_id and p.is_active
    on conflict do nothing;
  end if;
  return new;
end;
$$;

create trigger fill_department_chat
  after insert on public.conversations
  for each row execute function public.fill_department_chat();

-- When a staff member joins or changes department, update their department chat
create or replace function public.sync_department_chat()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  -- leave the old department's chat
  if tg_op = 'UPDATE' and old.department_id is distinct from new.department_id then
    delete from public.conversation_members m
    using public.conversations c
    where m.conversation_id = c.id and c.type = 'department'
      and c.department_id = old.department_id and m.user_id = new.id;
  end if;
  -- join the new department's chat
  if new.department_id is not null then
    insert into public.conversation_members (conversation_id, user_id)
    select c.id, new.id from public.conversations c
    where c.type = 'department' and c.department_id = new.department_id
    on conflict do nothing;
  end if;
  return new;
end;
$$;

create trigger sync_department_chat
  after insert or update of department_id on public.profiles
  for each row execute function public.sync_department_chat();

-- A new department automatically gets its chat
create or replace function public.create_department_chat()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.conversations (type, name, department_id)
  values ('department', new.name, new.id);
  return new;
end;
$$;

create trigger create_department_chat
  after insert on public.departments
  for each row execute function public.create_department_chat();


-- ---------- 8. Access rules (Row Level Security) ----------
alter table public.conversations        enable row level security;
alter table public.conversation_members enable row level security;
alter table public.messages             enable row level security;
alter table public.message_reads        enable row level security;

-- Conversations
create policy "conversations: read if visible" on public.conversations
  for select to authenticated using (public.can_see_conversation(id));
create policy "conversations: staff create groups and direct chats" on public.conversations
  for insert to authenticated
  with check (created_by = auth.uid()
              and (type in ('group', 'direct') or public.is_admin()));
create policy "conversations: manage own or admin" on public.conversations
  for update to authenticated
  using (public.can_manage_conversation(id)) with check (public.can_manage_conversation(id));
create policy "conversations: delete own or admin" on public.conversations
  for delete to authenticated using (public.can_manage_conversation(id));

-- Members
create policy "members: see members of my chats" on public.conversation_members
  for select to authenticated using (public.can_see_conversation(conversation_id));
create policy "members: chat admins add people" on public.conversation_members
  for insert to authenticated with check (public.can_manage_conversation(conversation_id));
create policy "members: update own read time" on public.conversation_members
  for update to authenticated using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "members: leave or remove" on public.conversation_members
  for delete to authenticated
  using (user_id = auth.uid() or public.can_manage_conversation(conversation_id));

-- Messages
create policy "messages: read in visible chats" on public.messages
  for select to authenticated using (public.can_see_conversation(conversation_id));
create policy "messages: post where allowed" on public.messages
  for insert to authenticated
  with check (sender_id = auth.uid() and public.can_post(conversation_id));
create policy "messages: edit or delete own" on public.messages
  for update to authenticated using (sender_id = auth.uid()) with check (sender_id = auth.uid());

-- Seen by
create policy "reads: see reads in visible chats" on public.message_reads
  for select to authenticated
  using (exists (select 1 from public.messages m
                 where m.id = message_id and public.can_see_conversation(m.conversation_id)));
create policy "reads: mark as seen" on public.message_reads
  for insert to authenticated
  with check (user_id = auth.uid()
              and exists (select 1 from public.messages m
                          where m.id = message_id and public.can_see_conversation(m.conversation_id)));


-- ---------- 9. Live updates (Supabase Realtime) ----------
-- New messages and "seen by" appear instantly without refreshing
alter publication supabase_realtime add table public.messages;
alter publication supabase_realtime add table public.message_reads;


-- ---------- 10. Starting data ----------
-- The all-staff announcements channel
insert into public.conversations (type, name, description)
values ('announcement', 'Announcements', 'All staff · only managers can post');

-- A chat for each department that already exists
-- (departments added later get theirs automatically)
insert into public.conversations (type, name, department_id)
select 'department', d.name, d.id from public.departments d
on conflict do nothing;
