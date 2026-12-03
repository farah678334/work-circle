-- ============================================================
-- Staff Hub · 03_files.sql
-- Folders, files, and the private "files" storage bucket
-- Run after 02_chat.sql: SQL Editor → New query → paste → Run
-- ============================================================

-- ---------- 1. Who can open a folder ----------
-- department : that department's staff (+ HR, director, admin)
-- all_staff  : everyone
-- managers   : heads, HR, director, admin only
create type public.folder_access as enum ('department', 'all_staff', 'managers');


-- ---------- 2. Folders ----------
create table public.folders (
  id            uuid primary key default gen_random_uuid(),
  name          text not null,
  access        public.folder_access not null,
  department_id uuid references public.departments (id) on delete cascade,
  created_by    uuid references public.profiles (id) on delete set null,
  created_at    timestamptz not null default now(),
  constraint department_folder_has_department
    check (access <> 'department' or department_id is not null)
);


-- ---------- 3. Files (the list; the actual files live in Storage) ----------
-- storage_path rules:
--   folder files : folders/<folder_id>/<random>-<file name>
--   chat files   : chats/<conversation_id>/<random>-<file name>
create table public.files (
  id              uuid primary key default gen_random_uuid(),
  folder_id       uuid references public.folders (id) on delete cascade,
  conversation_id uuid references public.conversations (id) on delete cascade,
  uploaded_by     uuid references public.profiles (id) on delete set null,
  name            text not null,                       -- shown to people, e.g. "Schedule.pdf"
  storage_path    text not null unique,                -- where it is in the bucket
  size_bytes      bigint not null check (size_bytes <= 10485760),   -- 10 MB max
  mime_type       text,                                -- e.g. application/pdf
  created_at      timestamptz not null default now(),
  constraint file_has_a_home check (folder_id is not null or conversation_id is not null)
);

create index on public.files (folder_id, created_at desc);
create index on public.files (conversation_id);

-- A message can carry a file (column created in 02_chat.sql)
alter table public.messages
  add constraint messages_file_id_fkey
  foreign key (file_id) references public.files (id) on delete set null;


-- ---------- 4. Helper functions ----------
-- Can the signed-in user open this folder?
create or replace function public.can_see_folder(f uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.folders fo
    where fo.id = f and public.my_role() is not null and (
         fo.access = 'all_staff'
      or (fo.access = 'managers'   and public.is_manager())
      or (fo.access = 'department' and (fo.department_id = public.my_department()
                                        or public.my_role() in ('hr', 'director', 'admin')))
    )
  )
$$;

-- Can the signed-in user upload into this folder?
-- department: its staff · all_staff and managers folders: managers only
create or replace function public.can_upload_to_folder(f uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.folders fo
    where fo.id = f and (
         (fo.access = 'department' and (fo.department_id = public.my_department() or public.is_admin()))
      or (fo.access in ('all_staff', 'managers') and public.is_manager())
    )
  )
$$;

-- Can the signed-in user create, rename or delete this folder?
-- admin/HR anywhere · a head of department in their own department
create or replace function public.can_manage_folder(dept uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select public.is_admin()
      or (public.my_role() = 'head' and dept is not null and dept = public.my_department())
$$;

-- Can the signed-in user see this file?
create or replace function public.can_see_file(fid uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.files fi
    where fi.id = fid and (
         (fi.folder_id is not null and public.can_see_folder(fi.folder_id))
      or (fi.conversation_id is not null and public.can_see_conversation(fi.conversation_id))
    )
  )
$$;


-- ---------- 5. Automatic folders ----------
-- Every new department gets its own folder
create or replace function public.create_department_folder()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.folders (name, access, department_id)
  values (new.name, 'department', new.id);
  return new;
end;
$$;

create trigger create_department_folder
  after insert on public.departments
  for each row execute function public.create_department_folder();

-- A file sent in a department chat is also saved in that department's folder
create or replace function public.file_chat_to_folder()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.folder_id is null and new.conversation_id is not null then
    select fo.id into new.folder_id
    from public.conversations c
    join public.folders fo on fo.department_id = c.department_id and fo.access = 'department'
    where c.id = new.conversation_id and c.type = 'department'
    limit 1;
  end if;
  return new;
end;
$$;

create trigger file_chat_to_folder
  before insert on public.files
  for each row execute function public.file_chat_to_folder();


-- ---------- 6. Access rules for the tables ----------
alter table public.folders enable row level security;
alter table public.files   enable row level security;

-- Folders
create policy "folders: read if allowed" on public.folders
  for select to authenticated using (public.can_see_folder(id));
create policy "folders: create" on public.folders
  for insert to authenticated
  with check (created_by = auth.uid() and public.can_manage_folder(department_id));
create policy "folders: rename" on public.folders
  for update to authenticated
  using (public.can_manage_folder(department_id)) with check (public.can_manage_folder(department_id));
create policy "folders: delete" on public.folders
  for delete to authenticated using (public.can_manage_folder(department_id));

-- Files
create policy "files: read if allowed" on public.files
  for select to authenticated using (public.can_see_file(id));
create policy "files: upload" on public.files
  for insert to authenticated
  with check (
    uploaded_by = auth.uid()
    and (folder_id is null or public.can_upload_to_folder(folder_id) or conversation_id is not null)
    and (conversation_id is null or public.can_post(conversation_id))
  );
create policy "files: delete own or admin" on public.files
  for delete to authenticated using (uploaded_by = auth.uid() or public.is_admin());


-- ---------- 7. The storage bucket (private, 10 MB per file) ----------
insert into storage.buckets (id, name, public, file_size_limit)
values ('files', 'files', false, 10485760)
on conflict (id) do update set public = false, file_size_limit = 10485760;


-- ---------- 8. Access rules for the stored files ----------
-- The first part of the path says where the file belongs:
--   folders/<folder_id>/...  or  chats/<conversation_id>/...
create policy "storage: open allowed files" on storage.objects
  for select to authenticated
  using (
    bucket_id = 'files' and (
         ((storage.foldername(name))[1] = 'folders'
          and public.can_see_folder(((storage.foldername(name))[2])::uuid))
      or ((storage.foldername(name))[1] = 'chats'
          and public.can_see_conversation(((storage.foldername(name))[2])::uuid))
    )
  );

create policy "storage: upload where allowed" on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'files' and (
         ((storage.foldername(name))[1] = 'folders'
          and public.can_upload_to_folder(((storage.foldername(name))[2])::uuid))
      or ((storage.foldername(name))[1] = 'chats'
          and public.can_post(((storage.foldername(name))[2])::uuid))
    )
  );

create policy "storage: delete own uploads or admin" on storage.objects
  for delete to authenticated
  using (bucket_id = 'files' and (owner_id = auth.uid()::text or public.is_admin()));


-- ---------- 9. Starting folders ----------
-- One folder per existing department (new departments get theirs automatically)
insert into public.folders (name, access, department_id)
select d.name, 'department', d.id from public.departments d;

-- Shared folders
insert into public.folders (name, access) values
  ('All staff',     'all_staff'),
  ('Managers only', 'managers');
