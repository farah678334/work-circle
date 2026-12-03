-- ============================================================
-- Staff Hub · 06_test_data.sql
-- Sample staff, chats, messages, attendance and requests for testing.
-- BEFORE running: create these 5 users in Authentication → Users → Add user
-- (password Test1234!, tick "Auto Confirm User"):
--   director@example.com, karim@example.com, maya@example.com,
--   rana@example.com, omar@example.com
-- Then: SQL Editor → New query → paste → Run
-- ============================================================

-- ---------- 1. Names, jobs, roles and departments ----------
update public.profiles set full_name = 'Nadia (Director)', job_title = 'Director', role = 'director',
  department_id = (select id from public.departments where name = 'Management')
where email = 'director@example.com';

update public.profiles set full_name = 'Karim F.', job_title = 'Programs coordinator', role = 'head',
  department_id = (select id from public.departments where name = 'Programs')
where email = 'karim@example.com';

update public.profiles set full_name = 'Maya S.', job_title = 'Workshop facilitator', role = 'staff',
  department_id = (select id from public.departments where name = 'Programs')
where email = 'maya@example.com';

update public.profiles set full_name = 'Rana T.', job_title = 'HR & finance officer', role = 'hr',
  department_id = (select id from public.departments where name = 'Finance & Admin')
where email = 'rana@example.com';

update public.profiles set full_name = 'Omar K.', job_title = 'Media officer', role = 'staff',
  department_id = (select id from public.departments where name = 'Media & Communication')
where email = 'omar@example.com';

-- Karim is head of Programs
update public.departments
set head_id = (select id from public.profiles where email = 'karim@example.com')
where name = 'Programs';


-- ---------- 2. Chats, messages, attendance, requests ----------
do $$
declare
  director uuid := (select id from public.profiles where email = 'director@example.com');
  karim    uuid := (select id from public.profiles where email = 'karim@example.com');
  maya     uuid := (select id from public.profiles where email = 'maya@example.com');
  rana     uuid := (select id from public.profiles where email = 'rana@example.com');
  omar     uuid := (select id from public.profiles where email = 'omar@example.com');
  me       uuid := (select id from public.profiles where role = 'admin' order by created_at limit 1);
  announce uuid := (select id from public.conversations where type = 'announcement' limit 1);
  programs uuid := (select c.id from public.conversations c
                    join public.departments d on d.id = c.department_id
                    where c.type = 'department' and d.name = 'Programs');
  festival uuid;
  dm       uuid;
  msg      uuid;
  today    date := (now() at time zone 'Asia/Beirut')::date;
begin
  if director is null or karim is null or maya is null or rana is null or omar is null then
    raise exception 'Create the 5 test users in Authentication first';
  end if;

  -- Announcement from the director, seen by two people
  insert into public.messages (conversation_id, sender_id, body)
  values (announce, director, 'Staff meeting moved to Thursday 11:00. Please read the agenda before the meeting.')
  returning id into msg;
  insert into public.message_reads (message_id, user_id) values (msg, karim), (msg, rana);

  -- Programs department chat
  insert into public.messages (conversation_id, sender_id, body, created_at) values
    (programs, karim, 'Final schedule for the winter workshops is ready. Please check your sessions.', now() - interval '40 minutes'),
    (programs, maya,  'Thanks! Can we move Saturday''s session to 11:00?',                               now() - interval '25 minutes');

  -- A project group across departments
  insert into public.conversations (type, name, description, created_by)
  values ('group', 'Spring Festival 2027', 'Planning group', karim)
  returning id into festival;
  insert into public.conversation_members (conversation_id, user_id) values
    (festival, maya), (festival, omar)
  on conflict do nothing;
  if me is not null then
    insert into public.conversation_members (conversation_id, user_id) values (festival, me) on conflict do nothing;
  end if;
  insert into public.messages (conversation_id, sender_id, body)
  values (festival, karim, 'First planning call next week. I''ll share the meeting link here.');

  -- A direct chat between Rana and Karim
  insert into public.conversations (type, created_by) values ('direct', rana) returning id into dm;
  insert into public.conversation_members (conversation_id, user_id) values (dm, karim) on conflict do nothing;
  insert into public.messages (conversation_id, sender_id, body)
  values (dm, rana, 'Hi Karim, please send the November receipts by Friday.');

  -- Today's attendance
  insert into public.attendance (user_id, work_date, check_in_at, method, status) values
    (karim,    today, now() - interval '3 hours', 'app_button', 'on_time'),
    (rana,     today, now() - interval '2 hours', 'app_button', 'late'),
    (director, today, now() - interval '3 hours', 'app_button', 'on_time')
  on conflict do nothing;
  insert into public.attendance (user_id, work_date, method, status, note)
  values (omar, today, 'manual', 'leave', 'Annual leave')
  on conflict do nothing;

  -- A leave request from Maya to HR
  insert into public.requests (type, recipient, subject, details, sender_id, leave_start, leave_end)
  values ('leave', 'hr', 'Leave request', 'Family event', maya, today + 21, today + 23);

  -- An anonymous suggestion to the director (no sender saved)
  insert into public.requests (type, recipient, subject, details, is_anonymous)
  values ('suggestion', 'director', 'Shared team calendar', 'A shared calendar would help us plan events together.', true);

  -- An IT issue from Omar to his head of department... Media has no head yet, so to HR
  insert into public.requests (type, recipient, subject, details, sender_id, status)
  values ('it_issue', 'hr', 'Office printer keeps jamming', 'Second floor printer.', omar, 'in_progress');
  insert into public.request_updates (request_id, author_id, message)
  select id, rana, 'A technician is coming Monday morning.'
  from public.requests where subject = 'Office printer keeps jamming';
end $$;
