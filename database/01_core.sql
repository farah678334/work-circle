-- ============================================================
-- Staff Hub · 01_core.sql
-- Organization settings, departments, staff profiles, roles
-- Run once in Supabase: SQL Editor → New query → paste → Run
-- ============================================================

-- ---------- 1. Roles ----------
-- staff     : regular employee
-- head      : head of a department
-- hr        : human resources
-- director  : the organization's director
-- admin     : manages accounts and settings
create type public.app_role as enum ('staff', 'head', 'hr', 'director', 'admin');


-- ---------- 2. Organization settings (one row only) ----------
-- Lets the same app show "Al Jana" (or any NGO) without the name in the code.
create table public.organization_settings (
  id                 int primary key default 1 check (id = 1),
  name               text not null,
  logo_url           text,
  primary_color      text default '#C2410C',
  work_start         time not null default '09:00',
  late_after_minutes int  not null default 15,     -- after 09:15 counts as late
  office_ip_ranges   text[] default '{}',          -- office Wi-Fi public IP(s), for check-in
  updated_at         timestamptz not null default now()
);


-- ---------- 3. Departments ----------
create table public.departments (
  id          uuid primary key default gen_random_uuid(),
  name        text not null unique,
  description text,
  created_at  timestamptz not null default now()
);


-- ---------- 4. Staff profiles (one per login) ----------
create table public.profiles (
  id            uuid primary key references auth.users (id) on delete cascade,
  full_name     text not null default '',
  email         text,
  job_title     text,
  phone         text,
  department_id uuid references public.departments (id) on delete set null,
  role          public.app_role not null default 'staff',
  avatar_url    text,
  is_active     boolean not null default true,
  created_at    timestamptz not null default now()
);

-- Each department has one head (a staff member)
alter table public.departments
  add column head_id uuid references public.profiles (id) on delete set null;

create index on public.profiles (department_id);


-- ---------- 5. Helper functions (used by the access rules) ----------
-- The signed-in user's role
create or replace function public.my_role()
returns public.app_role
language sql stable security definer set search_path = ''
as $$
  select role from public.profiles where id = auth.uid() and is_active
$$;

-- The signed-in user's department
create or replace function public.my_department()
returns uuid
language sql stable security definer set search_path = ''
as $$
  select department_id from public.profiles where id = auth.uid()
$$;

-- Admin or HR: can manage accounts and departments
create or replace function public.is_admin()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce(public.my_role() in ('admin', 'hr'), false)
$$;

-- Any manager: head, HR, director, admin
create or replace function public.is_manager()
returns boolean
language sql stable security definer set search_path = ''
as $$
  select coalesce(public.my_role() in ('head', 'hr', 'director', 'admin'), false)
$$;


-- ---------- 6. Create a profile automatically when someone signs up ----------
create or replace function public.handle_new_user()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, new.email, coalesce(new.raw_user_meta_data ->> 'full_name', ''));
  return new;
end;
$$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();


-- ---------- 7. Stop staff from promoting themselves ----------
-- Only admin/HR may change role, department or active status.
-- (In the SQL Editor there is no signed-in user, so you can still set the first admin.)
create or replace function public.protect_profile_fields()
returns trigger
language plpgsql security definer set search_path = ''
as $$
begin
  if auth.uid() is not null and not public.is_admin() then
    if new.role is distinct from old.role
       or new.department_id is distinct from old.department_id
       or new.is_active is distinct from old.is_active then
      raise exception 'Only admin or HR can change role, department or status';
    end if;
  end if;
  return new;
end;
$$;

create trigger protect_profile_fields
  before update on public.profiles
  for each row execute function public.protect_profile_fields();


-- ---------- 8. Access rules (Row Level Security) ----------
alter table public.organization_settings enable row level security;
alter table public.departments          enable row level security;
alter table public.profiles             enable row level security;

-- Organization settings: every signed-in user reads; admin/HR edits
create policy "settings: read" on public.organization_settings
  for select to authenticated using (true);
create policy "settings: admin edits" on public.organization_settings
  for update to authenticated using (public.is_admin()) with check (public.is_admin());

-- Departments: every signed-in user reads; admin/HR manages
create policy "departments: read" on public.departments
  for select to authenticated using (true);
create policy "departments: admin inserts" on public.departments
  for insert to authenticated with check (public.is_admin());
create policy "departments: admin updates" on public.departments
  for update to authenticated using (public.is_admin()) with check (public.is_admin());
create policy "departments: admin deletes" on public.departments
  for delete to authenticated using (public.is_admin());

-- Profiles: staff directory visible to every signed-in user;
-- each person edits their own (name, phone, photo); admin/HR edit anyone
create policy "profiles: read" on public.profiles
  for select to authenticated using (true);
create policy "profiles: edit own" on public.profiles
  for update to authenticated using (id = auth.uid()) with check (id = auth.uid());
create policy "profiles: admin edits" on public.profiles
  for update to authenticated using (public.is_admin()) with check (public.is_admin());


-- ---------- 9. Starting data (sample; change to Al Jana's real departments) ----------
insert into public.organization_settings (id, name) values (1, 'Al Jana');

insert into public.departments (name, description) values
  ('Programs',              'Workshops, trainings and events'),
  ('Finance & Admin',       'Budget, receipts, HR and office'),
  ('Media & Communication', 'Photos, videos, press and social media'),
  ('Management',            'Director and heads of department');


-- ============================================================
-- AFTER RUNNING: make yourself the first admin
-- 1. Sign up in your app (or Authentication → Users → Add user)
-- 2. Run this, with your email:
--    update public.profiles set role = 'admin' where email = 'you@example.com';
-- ============================================================
