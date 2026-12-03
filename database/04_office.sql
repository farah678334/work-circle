-- ============================================================
-- Staff Hub · 04_office.sql
-- Attendance, fingerprint check-in, complaints & requests
-- Run after 03_files.sql: SQL Editor → New query → paste → Run
-- ============================================================

-- The organization's time zone (used for dates and "late")
alter table public.organization_settings
  add column timezone text not null default 'Asia/Beirut';


-- ============================================================
-- PART A · ATTENDANCE
-- ============================================================

create type public.attendance_method as enum ('phone_fingerprint', 'office_scanner', 'qr', 'manual');
create type public.attendance_status as enum ('on_time', 'late', 'leave', 'field_visit', 'absent');

-- One row per person per working day
create table public.attendance (
  id           uuid primary key default gen_random_uuid(),
  user_id      uuid not null references public.profiles (id) on delete cascade,
  work_date    date not null,
  check_in_at  timestamptz,
  check_out_at timestamptz,
  method       public.attendance_method not null default 'manual',
  status       public.attendance_status not null default 'on_time',
  note         text,
  recorded_by  uuid references public.profiles (id) on delete set null,  -- set when HR edits by hand
  created_at   timestamptz not null default now(),
  unique (user_id, work_date),
  constraint out_after_in check (check_out_at is null or check_in_at is null or check_out_at >= check_in_at)
);

create index on public.attendance (work_date);


-- ---------- Fingerprint (WebAuthn) ----------
-- Each staff phone registered for check-in. Only a PUBLIC key is stored:
-- the fingerprint itself never leaves the phone.
create table public.webauthn_credentials (
  id            uuid primary key default gen_random_uuid(),
  user_id       uuid not null references public.profiles (id) on delete cascade,
  credential_id text not null unique,
  public_key    text not null,
  counter       bigint not null default 0,
  device_name   text,                                  -- e.g. "Rouaa's phone"
  transports    text[],
  created_at    timestamptz not null default now(),
  last_used_at  timestamptz
);

-- Short-lived one-time codes used during a fingerprint check
create table public.webauthn_challenges (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null references public.profiles (id) on delete cascade,
  challenge  text not null,
  expires_at timestamptz not null default now() + interval '5 minutes'
);


-- ---------- Check in / check out ----------
-- Called ONLY by the server (Edge Function) after the fingerprint and the
-- office Wi-Fi are verified, so nobody can check in from home by editing data.
create or replace function public.record_check_in(p_user uuid, p_method public.attendance_method)
returns public.attendance
language plpgsql security definer set search_path = ''
as $$
declare
  s      public.organization_settings;
  t_here timestamp;
  r      public.attendance;
begin
  select * into s from public.organization_settings where id = 1;
  t_here := now() at time zone s.timezone;

  insert into public.attendance (user_id, work_date, check_in_at, method, status)
  values (
    p_user, t_here::date, now(), p_method,
    case when t_here::time > s.work_start + make_interval(mins => s.late_after_minutes)
         then 'late'::public.attendance_status else 'on_time'::public.attendance_status end
  )
  on conflict (user_id, work_date) do nothing
  returning * into r;

  -- already checked in today: return that row
  if r.id is null then
    select * into r from public.attendance where user_id = p_user and work_date = t_here::date;
  end if;
  return r;
end;
$$;

create or replace function public.record_check_out(p_user uuid)
returns public.attendance
language plpgsql security definer set search_path = ''
as $$
declare
  tz text;
  r  public.attendance;
begin
  select timezone into tz from public.organization_settings where id = 1;
  update public.attendance
     set check_out_at = now()
   where user_id = p_user
     and work_date = (now() at time zone tz)::date
     and check_in_at is not null
  returning * into r;
  return r;
end;
$$;

-- Only the server may call these two
revoke execute on function public.record_check_in(uuid, public.attendance_method) from public, anon, authenticated;
revoke execute on function public.record_check_out(uuid) from public, anon, authenticated;
grant  execute on function public.record_check_in(uuid, public.attendance_method) to service_role;
grant  execute on function public.record_check_out(uuid) to service_role;


-- ---------- Attendance access rules ----------
alter table public.attendance           enable row level security;
alter table public.webauthn_credentials enable row level security;
alter table public.webauthn_challenges  enable row level security;   -- no policies: server only

-- Everyone sees their own; HR, director and admin see all;
-- a head of department sees their department
create policy "attendance: read" on public.attendance
  for select to authenticated
  using (
       user_id = auth.uid()
    or public.my_role() in ('hr', 'director', 'admin')
    or (public.my_role() = 'head' and exists (
          select 1 from public.profiles p
          where p.id = user_id and p.department_id = public.my_department()))
  );

-- Only HR or admin edit by hand (corrections, leave, field visits)
create policy "attendance: HR adds" on public.attendance
  for insert to authenticated with check (public.is_admin() and recorded_by = auth.uid());
create policy "attendance: HR edits" on public.attendance
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "attendance: HR deletes" on public.attendance
  for delete to authenticated using (public.is_admin());

-- Staff see and remove their own registered phones (adding goes through the server)
create policy "credentials: read own" on public.webauthn_credentials
  for select to authenticated using (user_id = auth.uid());
create policy "credentials: remove own" on public.webauthn_credentials
  for delete to authenticated using (user_id = auth.uid() or public.is_admin());


-- ============================================================
-- PART B · COMPLAINTS & REQUESTS
-- ============================================================

create type public.request_type      as enum ('complaint', 'suggestion', 'leave', 'it_issue');
create type public.request_recipient as enum ('hr', 'director', 'department_head');
create type public.request_status    as enum ('received', 'in_progress', 'approved', 'rejected', 'resolved');

create sequence public.request_number_seq start 100;

create table public.requests (
  id                      uuid primary key default gen_random_uuid(),
  tracking_no             text not null unique
                          default 'REQ-' || lpad(nextval('public.request_number_seq')::text, 4, '0'),
  type                    public.request_type not null,
  recipient               public.request_recipient not null,
  recipient_department_id uuid references public.departments (id) on delete set null,
  subject                 text not null,
  details                 text not null default '',
  is_anonymous            boolean not null default false,
  sender_id               uuid references public.profiles (id) on delete set null,  -- EMPTY when anonymous
  anon_token_hash         text,                       -- lets an anonymous sender follow their request
  status                  public.request_status not null default 'received',
  leave_start             date,
  leave_end               date,
  created_at              timestamptz not null default now(),
  updated_at              timestamptz not null default now(),
  constraint anonymous_has_no_sender check (not is_anonymous or sender_id is null),
  constraint leave_has_dates check (type <> 'leave' or (leave_start is not null and leave_end >= leave_start)),
  constraint head_has_department check (recipient <> 'department_head' or recipient_department_id is not null)
);

-- Replies and status changes
create table public.request_updates (
  id         uuid primary key default gen_random_uuid(),
  request_id uuid not null references public.requests (id) on delete cascade,
  author_id  uuid references public.profiles (id) on delete set null,
  message    text,
  new_status public.request_status,
  created_at timestamptz not null default now()
);

create index on public.request_updates (request_id, created_at);


-- ---------- Who handles a request ----------
-- hr → HR · director → the director · department_head → that department's head
-- (admin does NOT read complaints: they are private to the chosen recipient)
create or replace function public.can_handle_request(req uuid)
returns boolean
language sql stable security definer set search_path = ''
as $$
  select exists (
    select 1 from public.requests r
    where r.id = req and (
         (r.recipient = 'hr'              and public.my_role() = 'hr')
      or (r.recipient = 'director'        and public.my_role() = 'director')
      or (r.recipient = 'department_head' and public.my_role() = 'head'
                                          and r.recipient_department_id = public.my_department())
    )
  )
$$;


-- ---------- Submitting a request ----------
-- The app calls this instead of writing to the table directly.
-- For an anonymous request it returns a secret code; only its fingerprint (hash)
-- is stored, so even the database cannot tell who sent it.
create or replace function public.submit_request(
  p_type        public.request_type,
  p_recipient   public.request_recipient,
  p_subject     text,
  p_details     text,
  p_anonymous   boolean default false,
  p_leave_start date default null,
  p_leave_end   date default null
)
returns jsonb
language plpgsql security definer set search_path = ''
as $$
declare
  dept   uuid;
  secret text;
  tn     text;
begin
  if public.my_role() is null then
    raise exception 'Please sign in first';
  end if;
  if p_type = 'leave' and p_anonymous then
    raise exception 'Leave requests cannot be anonymous';
  end if;

  if p_recipient = 'department_head' then
    dept := public.my_department();
  end if;
  if p_anonymous then
    secret := replace(gen_random_uuid()::text, '-', '');
  end if;

  insert into public.requests (type, recipient, recipient_department_id, subject, details,
                               is_anonymous, sender_id, anon_token_hash, leave_start, leave_end)
  values (p_type, p_recipient, dept, p_subject, coalesce(p_details, ''),
          p_anonymous,
          case when p_anonymous then null else auth.uid() end,
          case when p_anonymous then encode(sha256(convert_to(secret, 'UTF8')), 'hex') end,
          p_leave_start, p_leave_end)
  returning tracking_no into tn;

  return jsonb_build_object('tracking_no', tn, 'secret', secret);
end;
$$;

-- An anonymous sender follows their request with the tracking number + secret
create or replace function public.track_anonymous_request(p_tracking text, p_secret text)
returns jsonb
language sql stable security definer set search_path = ''
as $$
  select jsonb_build_object(
    'tracking_no', r.tracking_no,
    'subject',     r.subject,
    'status',      r.status,
    'updates', coalesce((
       select jsonb_agg(jsonb_build_object('message', u.message, 'status', u.new_status, 'at', u.created_at)
                        order by u.created_at)
       from public.request_updates u where u.request_id = r.id), '[]'::jsonb)
  )
  from public.requests r
  where r.tracking_no = p_tracking
    and r.anon_token_hash = encode(sha256(convert_to(p_secret, 'UTF8')), 'hex')
$$;


-- ---------- A reply with a new status changes the request ----------
create or replace function public.apply_request_update()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.new_status is not null then
    update public.requests set status = new.new_status, updated_at = now()
    where id = new.request_id;
  else
    update public.requests set updated_at = now() where id = new.request_id;
  end if;
  return new;
end;
$$;

create trigger apply_request_update
  after insert on public.request_updates
  for each row execute function public.apply_request_update();


-- ---------- An approved leave fills the attendance days ----------
create or replace function public.leave_to_attendance()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if new.type = 'leave' and new.status = 'approved' and old.status is distinct from 'approved'
     and new.sender_id is not null then
    insert into public.attendance (user_id, work_date, method, status, note)
    select new.sender_id, d::date, 'manual', 'leave', 'Approved leave ' || new.tracking_no
    from generate_series(new.leave_start, new.leave_end, interval '1 day') d
    where extract(isodow from d) < 6          -- Monday to Friday
    on conflict (user_id, work_date) do update set status = 'leave', note = excluded.note;
  end if;
  return new;
end;
$$;

create trigger leave_to_attendance
  after update of status on public.requests
  for each row execute function public.leave_to_attendance();


-- ---------- Request access rules ----------
alter table public.requests        enable row level security;
alter table public.request_updates enable row level security;

-- Read: the sender (if not anonymous) and the chosen recipient only.
-- No insert/update policies: requests are created with submit_request()
-- and changed only by posting an update.
create policy "requests: sender or recipient reads" on public.requests
  for select to authenticated
  using (sender_id = auth.uid() or public.can_handle_request(id));

create policy "updates: read with the request" on public.request_updates
  for select to authenticated
  using (exists (select 1 from public.requests r
                 where r.id = request_id
                   and (r.sender_id = auth.uid() or public.can_handle_request(r.id))));

-- The recipient replies and changes status; the sender can add a reply (no status change)
create policy "updates: reply" on public.request_updates
  for insert to authenticated
  with check (
    author_id = auth.uid()
    and (
         public.can_handle_request(request_id)
      or (new_status is null and exists (select 1 from public.requests r
                                          where r.id = request_id and r.sender_id = auth.uid()))
    )
  );
