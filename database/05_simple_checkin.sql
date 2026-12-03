-- ============================================================
-- Staff Hub · 05_simple_checkin.sql
-- First version of attendance: a simple "Check in" / "Check out"
-- button in the app. Fingerprint check-in comes later and will
-- replace this.
-- Run after 04_office.sql: SQL Editor → New query → paste → Run
-- ============================================================

-- A new way of checking in: the button in the app
alter type public.attendance_method add value if not exists 'app_button';

-- Staff check themselves in (only themselves, only today)
create or replace function public.check_in()
returns public.attendance
language plpgsql security definer set search_path = ''
as $$
begin
  if public.my_role() is null then
    raise exception 'Please sign in first';
  end if;
  return public.record_check_in(auth.uid(), 'app_button');
end;
$$;

-- Staff check themselves out
create or replace function public.check_out()
returns public.attendance
language plpgsql security definer set search_path = ''
as $$
begin
  if public.my_role() is null then
    raise exception 'Please sign in first';
  end if;
  return public.record_check_out(auth.uid());
end;
$$;

-- Signed-in staff may use the buttons; visitors may not
revoke execute on function public.check_in()  from public, anon;
revoke execute on function public.check_out() from public, anon;
grant  execute on function public.check_in()  to authenticated;
grant  execute on function public.check_out() to authenticated;

-- ============================================================
-- In the React app:
--   await supabase.rpc('check_in')
--   await supabase.rpc('check_out')
-- ============================================================
