-- ============================================================
-- Staff Hub · 09_reset_demo_data.sql   (TCP-40)
-- Puts the database back to clean, realistic demo data.
--
-- !!! THIS CANNOT BE UNDONE !!!
-- Everything in the DELETES list is gone for good. Run it only on the
-- test/demo project, on the day of the demo, and only after reading it.
--
-- HOW TO RUN: Supabase → SQL Editor → New query → paste this whole file → Run.
-- Everything happens inside ONE "do" block, which is one transaction:
-- if any line fails, NOTHING is changed (all or nothing).
--
-- KEEPS (not touched):
--   * login accounts (auth.users) and their profiles (names, roles, departments)
--   * departments and organization_settings
--   * folders and the files in them
--   * the Announcements chat and the department chats (only their messages go)
--   * fingerprint registrations (webauthn_*)
--
-- DELETES:
--   * all "seen by" marks (message_reads) and all messages, in every chat
--   * group chats and direct chats, with their members
--     (files that were sent INSIDE a group or direct chat go with them, because a
--      file row must belong to a chat or a folder. Files sent in a department
--      chat stay, as they are also in that department's folder. The deleted
--      files' contents stay in Storage; only their list entries are removed.)
--   * all attendance
--   * all requests and their replies (request_updates);
--     tracking numbers start again at REQ-0100
--
-- RE-CREATES (like 06_test_data.sql, with realistic Beirut times):
--   * an announcement from the director, seen by Karim and Rana
--   * 3 messages in the Programs chat
--   * the "Spring Festival 2027" group (created by Karim; Maya, Omar and the
--     admin are members) with one message
--   * a direct chat between Rana and Karim with one message
--   * today's attendance: Karim 08:47 on time, the director 08:55 on time,
--     Rana 09:24 late, Omar on leave. Maya has no record, so she can check in live.
--     (Run it on the demo day itself: the times are for "today".)
--   * requests:
--       REQ-0100  leave request from Maya to HR, Monday + Tuesday in about 2 weeks
--       REQ-0101  anonymous suggestion to the director.
--                 Trackable on /track with the secret code:  demo-garden-2027
--       REQ-0102  IT issue from Omar to HR, "In progress", with one reply from Rana
--
-- NEEDS: the 5 test users (director, karim, maya, rana, omar @example.com,
-- see 06_test_data.sql) and one admin account (role = 'admin').
-- ============================================================

do $$
declare
  -- ---------- the people ----------
  director uuid := (select id from public.profiles where email = 'director@example.com');
  karim    uuid := (select id from public.profiles where email = 'karim@example.com');
  maya     uuid := (select id from public.profiles where email = 'maya@example.com');
  rana     uuid := (select id from public.profiles where email = 'rana@example.com');
  omar     uuid := (select id from public.profiles where email = 'omar@example.com');
  me       uuid := (select id from public.profiles where role = 'admin' order by created_at limit 1);

  -- ---------- the chats we keep ----------
  announce uuid := (select id from public.conversations where type = 'announcement' order by created_at limit 1);
  programs uuid := (select c.id from public.conversations c
                    join public.departments d on d.id = c.department_id
                    where c.type = 'department' and d.name = 'Programs');

  -- ---------- today, in the office time zone ----------
  tz       text := coalesce((select timezone from public.organization_settings where id = 1), 'Asia/Beirut');
  today    date;
  leave_monday date;

  festival uuid;
  dm       uuid;
  msg      uuid;
  it_issue uuid;
begin
  -- ===== 0. Safety checks: stop before deleting anything if something is missing =====
  if director is null or karim is null or maya is null or rana is null or omar is null then
    raise exception 'The 5 test users are missing (see 06_test_data.sql). Nothing was changed.';
  end if;
  if me is null then
    raise exception 'No admin account (role = ''admin'') found. Nothing was changed.';
  end if;
  if announce is null or programs is null then
    raise exception 'The Announcements or Programs chat is missing. Nothing was changed.';
  end if;

  today := (now() at time zone tz)::date;

  -- ===== 1. DELETE (children first, then parents) =====

  -- Chats: "seen by" marks, then messages (in every chat)
  delete from public.message_reads;
  delete from public.messages;

  -- Group and direct chats: their members, then the chats themselves
  -- (files sent inside these chats are removed with them, see the top comment)
  delete from public.conversation_members m
  using public.conversations c
  where m.conversation_id = c.id and c.type in ('group', 'direct');
  delete from public.conversations where type in ('group', 'direct');

  -- Attendance
  delete from public.attendance;

  -- Requests: replies first, then the requests; numbers start again at REQ-0100
  delete from public.request_updates;
  delete from public.requests;
  perform setval('public.request_number_seq', 100, false);  -- false = the NEXT number is 100

  -- ===== 2. Department chats: make sure everyone is in their department's chat =====
  insert into public.conversation_members (conversation_id, user_id)
  select c.id, p.id
  from public.conversations c
  join public.profiles p on p.department_id = c.department_id and p.is_active
  where c.type = 'department'
  on conflict do nothing;

  -- Nothing is read yet: the demo starts with fresh unread badges
  update public.conversation_members set last_read_at = null;

  -- ===== 3. RE-CREATE the demo data =====

  -- Announcement from the director, seen by two people
  insert into public.messages (conversation_id, sender_id, body, created_at)
  values (announce, director,
          'Staff meeting moved to Thursday 11:00. Please read the agenda before the meeting.',
          now() - interval '2 hours')
  returning id into msg;
  insert into public.message_reads (message_id, user_id) values (msg, karim), (msg, rana);

  -- Programs department chat
  insert into public.messages (conversation_id, sender_id, body, created_at) values
    (programs, karim, 'Good morning! The final schedule for the winter workshops is ready. Please check your sessions.', now() - interval '50 minutes'),
    (programs, maya,  'Thanks Karim! Can we move Saturday''s session to 11:00?',                                       now() - interval '35 minutes'),
    (programs, karim, 'Yes, 11:00 works. I''ll update the schedule.',                                                    now() - interval '20 minutes');

  -- "Spring Festival 2027" group: Karim creates it (a trigger adds him as the group admin)
  insert into public.conversations (type, name, description, created_by)
  values ('group', 'Spring Festival 2027', 'Planning group for the spring festival', karim)
  returning id into festival;
  insert into public.conversation_members (conversation_id, user_id) values
    (festival, maya), (festival, omar), (festival, me)
  on conflict do nothing;
  insert into public.messages (conversation_id, sender_id, body, created_at)
  values (festival, karim, 'Welcome everyone! First planning call next week. Use the Video call button at the top of this chat.',
          now() - interval '1 hour');

  -- Direct chat between Rana and Karim (Rana starts it; the trigger adds her)
  insert into public.conversations (type, created_by) values ('direct', rana) returning id into dm;
  insert into public.conversation_members (conversation_id, user_id) values (dm, karim) on conflict do nothing;
  insert into public.messages (conversation_id, sender_id, body, created_at)
  values (dm, rana, 'Hi Karim, please send the November receipts by Friday.', now() - interval '30 minutes');

  -- Today's attendance with realistic times.
  -- (today + time '08:47') is "08:47 on that day" with no time zone;
  -- "at time zone tz" says: that is 08:47 in Beirut, and turns it into a real moment.
  insert into public.attendance (user_id, work_date, check_in_at, method, status) values
    (karim,    today, (today + time '08:47') at time zone tz, 'app_button', 'on_time'),
    (director, today, (today + time '08:55') at time zone tz, 'app_button', 'on_time'),
    (rana,     today, (today + time '09:24') at time zone tz, 'app_button', 'late');
  insert into public.attendance (user_id, work_date, method, status, note)
  values (omar, today, 'manual', 'leave', 'Annual leave');

  -- REQ-0100: leave request from Maya to HR, on a Monday and Tuesday about 2 weeks from now
  -- isodow: Monday = 1 ... Sunday = 7. This moves "today + 14" forward to the next Monday.
  leave_monday := (today + 14) + ((8 - extract(isodow from today + 14)::int) % 7);
  insert into public.requests (type, recipient, subject, details, sender_id, leave_start, leave_end, created_at, updated_at)
  values ('leave', 'hr', 'Family event', 'Two days for a family wedding.', maya,
          leave_monday, leave_monday + 1, now() - interval '1 day', now() - interval '1 day');

  -- REQ-0101: anonymous suggestion to the director. No sender is saved.
  -- Only the FINGERPRINT (sha256 hash) of the secret code is stored, exactly like the app does,
  -- so it can be followed on /track with REQ-0101 + demo-garden-2027.
  insert into public.requests (type, recipient, subject, details, is_anonymous, anon_token_hash, created_at, updated_at)
  values ('suggestion', 'director', 'Shared team calendar',
          'A shared calendar would help us plan events together.', true,
          encode(sha256(convert_to('demo-garden-2027', 'UTF8')), 'hex'),
          now() - interval '3 hours', now() - interval '3 hours');

  -- REQ-0102: IT issue from Omar to HR, in progress, with one reply from Rana
  insert into public.requests (type, recipient, subject, details, sender_id, status, created_at, updated_at)
  values ('it_issue', 'hr', 'Office printer keeps jamming', 'The second floor printer jams on every print.', omar,
          'in_progress', now() - interval '2 days', now() - interval '2 days')
  returning id into it_issue;
  insert into public.request_updates (request_id, author_id, message, created_at)
  values (it_issue, rana, 'A technician is coming tomorrow morning.', now() - interval '1 day');

  raise notice 'Demo data reset done for % (%).', today, tz;
end $$;

-- ---------- Check the result (optional: select these lines and Run) ----------
-- select type, coalesce(name, '(direct)') as chat,
--        (select count(*) from public.messages m where m.conversation_id = c.id) as messages,
--        (select count(*) from public.conversation_members cm where cm.conversation_id = c.id) as members
-- from public.conversations c order by type, name;
--
-- select p.full_name, a.status, a.check_in_at at time zone 'Asia/Beirut' as beirut_time
-- from public.attendance a join public.profiles p on p.id = a.user_id;
--
-- select tracking_no, type, recipient, status, is_anonymous from public.requests order by tracking_no;
