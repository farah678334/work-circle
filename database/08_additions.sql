-- 08_additions.sql
-- Things the backend needs that the first 7 files did not include.
-- Each block below was run once on the Supabase project (SQL Editor).

-- ============================================================
-- Chat: unread counts and direct chats
-- ============================================================

-- Unread messages per chat for the signed-in user.
--  * Chats I am a member of: messages newer than my last_read_at.
--  * Announcements (no member rows): messages I have not marked as seen.
-- It runs as the caller, so Row Level Security still applies.
create or replace function public.unread_counts()
returns table (chat_id uuid, unread int)
language sql stable
set search_path = ''
as $$
  select m.conversation_id as chat_id, count(*)::int as unread
  from public.conversation_members cm
  join public.messages m on m.conversation_id = cm.conversation_id
  where cm.user_id = auth.uid()
    and m.deleted_at is null
    and m.sender_id is distinct from auth.uid()
    and (cm.last_read_at is null or m.created_at > cm.last_read_at)
  group by m.conversation_id

  union all

  select m.conversation_id as chat_id, count(*)::int as unread
  from public.messages m
  join public.conversations c on c.id = m.conversation_id and c.type = 'announcement'
  where m.deleted_at is null
    and m.sender_id is distinct from auth.uid()
    and not exists (
      select 1 from public.message_reads r
      where r.message_id = m.id and r.user_id = auth.uid()
    )
  group by m.conversation_id
$$;

-- Open the direct chat between me and another person (create it if needed).
create or replace function public.get_or_create_direct(p_other uuid)
returns uuid
language plpgsql security definer set search_path = ''
as $$
declare
  me   uuid := auth.uid();
  conv uuid;
begin
  if me is null or public.my_role() is null then
    raise exception 'Please sign in first';
  end if;
  if p_other is null or p_other = me then
    raise exception 'Choose another person';
  end if;
  if not exists (select 1 from public.profiles where id = p_other and is_active) then
    raise exception 'That person does not exist';
  end if;

  -- Two quick calls for the same pair must not create two chats
  perform pg_advisory_xact_lock(
    hashtext(least(me::text, p_other::text) || greatest(me::text, p_other::text))
  );

  -- Is there already a direct chat with both of us in it?
  select c.id into conv
  from public.conversations c
  where c.type = 'direct'
    and exists (select 1 from public.conversation_members m
                where m.conversation_id = c.id and m.user_id = me)
    and exists (select 1 from public.conversation_members m
                where m.conversation_id = c.id and m.user_id = p_other)
  limit 1;

  if conv is not null then
    return conv;
  end if;

  -- The trigger from 02_chat.sql adds me as a member automatically
  insert into public.conversations (type, created_by)
  values ('direct', me)
  returning id into conv;

  insert into public.conversation_members (conversation_id, user_id)
  values (conv, p_other)
  on conflict do nothing;

  return conv;
end;
$$;

-- Only signed-in users may call them (not visitors)
revoke execute on function public.unread_counts()              from public, anon;
revoke execute on function public.get_or_create_direct(uuid)   from public, anon;
grant  execute on function public.unread_counts()              to authenticated;
grant  execute on function public.get_or_create_direct(uuid)   to authenticated;

-- ---------- Fix: who may add a file row ----------
-- Before: a file row naming a chat skipped the folder check, so staff could
-- list files in folders they cannot access.
-- Now: folder files need upload rights; chat files need posting rights, and the
-- folder must be empty or the chat's own department folder.
create or replace function public.file_home_ok(conv uuid, fol uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select case
    when conv is null then fol is not null and public.can_upload_to_folder(fol)
    else public.can_post(conv) and (
      fol is null or exists (
        select 1 from public.conversations c
        join public.folders fo on fo.department_id = c.department_id and fo.access = 'department'
        where c.id = conv and c.type = 'department' and fo.id = fol))
  end
$$;

revoke execute on function public.file_home_ok(uuid, uuid) from public, anon;
grant execute on function public.file_home_ok(uuid, uuid) to authenticated;

drop policy if exists "files: upload" on public.files;
create policy "files: upload" on public.files
  for insert to authenticated
  with check (uploaded_by = auth.uid() and public.file_home_ok(conversation_id, folder_id));

  -- ---------- Attendance: monthly summary and leave days left ----------
  -- How many leave days a person gets each year (change the number if Al Jana's is different)
alter table public.organization_settings
  add column if not exists annual_leave_days int not null default 15;

-- The signed-in person's summary for one month, plus leave days used and left this year
create or replace function public.my_attendance_summary(p_month date default null)
returns table (
  month_start          date,
  on_time_days         int,
  late_days            int,
  leave_days           int,
  field_visit_days     int,
  absent_days          int,
  leave_allowance      int,
  leave_used_this_year int,
  leave_days_left      int
)
language sql stable set search_path = ''
as $$
  with org as (
    select annual_leave_days as allowance, timezone as tz
    from public.organization_settings where id = 1
  ),
  m as (
    select date_trunc('month', coalesce(p_month, (now() at time zone org.tz)::date))::date as d
    from org
  ),
  used as (
    select count(*)::int as n
    from public.attendance a, m
    where a.user_id = auth.uid() and a.status = 'leave'
      and a.work_date >= date_trunc('year', m.d)::date
      and a.work_date <  (date_trunc('year', m.d) + interval '1 year')::date
  )
  select
    m.d,
    (select count(*) from public.attendance a where a.user_id = auth.uid() and a.status = 'on_time'
       and a.work_date >= m.d and a.work_date < (m.d + interval '1 month'))::int,
    (select count(*) from public.attendance a where a.user_id = auth.uid() and a.status = 'late'
       and a.work_date >= m.d and a.work_date < (m.d + interval '1 month'))::int,
    (select count(*) from public.attendance a where a.user_id = auth.uid() and a.status = 'leave'
       and a.work_date >= m.d and a.work_date < (m.d + interval '1 month'))::int,
    (select count(*) from public.attendance a where a.user_id = auth.uid() and a.status = 'field_visit'
       and a.work_date >= m.d and a.work_date < (m.d + interval '1 month'))::int,
    (select count(*) from public.attendance a where a.user_id = auth.uid() and a.status = 'absent'
       and a.work_date >= m.d and a.work_date < (m.d + interval '1 month'))::int,
    org.allowance,
    used.n,
    greatest(org.allowance - used.n, 0)
  from m, org, used
$$;

revoke execute on function public.my_attendance_summary(date) from public, anon;
grant  execute on function public.my_attendance_summary(date) to authenticated;
