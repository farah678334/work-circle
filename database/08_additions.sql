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