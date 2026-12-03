-- 07_grants.sql
-- Table permissions (grants) for logged-in users.
--
-- Why: the tables created by 01-06 had no SELECT/INSERT/UPDATE/DELETE
-- permission for the `authenticated` role, so reading any table failed with
-- "permission denied for table ...", even for a logged-in user.
--
-- How the layers work together:
--   1. Login (Supabase Auth)          -> who the user is
--   2. Table permissions (this file)  -> which tables a role may touch and how
--   3. Row Level Security (01-06)     -> which rows each person may see
--
-- Row Level Security is enabled on all 14 tables, so these grants do not open
-- any data by themselves. The `anon` role (not logged in) gets no permissions.
--
-- Already run on the Supabase project. Do not run it twice by mistake;
-- running it again is harmless, but it is not needed.

-- 1) Logged-in users can reach the public schema and use the tables.
grant usage on schema public to authenticated;

grant select, insert, update, delete
  on all tables in schema public to authenticated;

grant usage, select on all sequences in schema public to authenticated;

-- Tables created later get the same permissions automatically.
alter default privileges in schema public
  grant select, insert, update, delete on tables to authenticated;

-- 2) Remove permissions the app never needs.
--    TRUNCATE ignores Row Level Security, so nobody should hold it.
revoke truncate, references, trigger
  on all tables in schema public from anon, authenticated;

-- Check (read only): authenticated should show SELECT, INSERT, UPDATE, DELETE
-- and anon should show no rows.
-- select table_name, grantee, privilege_type
-- from information_schema.role_table_grants
-- where table_schema = 'public'
--   and table_name = 'profiles'
--   and grantee in ('anon', 'authenticated');
