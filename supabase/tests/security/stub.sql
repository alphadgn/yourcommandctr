-- Minimal stand-in for the hosted platform, for local authorization tests only.
CREATE ROLE anon NOLOGIN;
CREATE ROLE authenticated NOLOGIN;
CREATE ROLE service_role NOLOGIN BYPASSRLS;
GRANT USAGE ON SCHEMA public TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON TABLES TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT ALL ON SEQUENCES TO anon, authenticated, service_role;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT EXECUTE ON FUNCTIONS TO anon, authenticated, service_role;

CREATE SCHEMA auth;
CREATE TABLE auth.users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), email text UNIQUE,
  raw_user_meta_data jsonb NOT NULL DEFAULT '{}', created_at timestamptz NOT NULL DEFAULT now()
);
CREATE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS
  $$ SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
CREATE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$ SELECT current_user::text $$;
CREATE TABLE auth.mfa_factors (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid, status text);
GRANT USAGE ON SCHEMA auth TO anon, authenticated, service_role;

CREATE SCHEMA storage;
CREATE TABLE storage.buckets (id text PRIMARY KEY, name text, public boolean);
CREATE TABLE storage.objects (id uuid PRIMARY KEY DEFAULT gen_random_uuid(), bucket_id text, name text);
ALTER TABLE storage.objects ENABLE ROW LEVEL SECURITY;
CREATE FUNCTION storage.foldername(name text) RETURNS text[] LANGUAGE sql IMMUTABLE AS
  $$ SELECT (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
GRANT USAGE ON SCHEMA storage TO anon, authenticated, service_role;
GRANT ALL ON storage.objects TO anon, authenticated, service_role;

CREATE SCHEMA pgmq;
CREATE TABLE pgmq.messages (queue text, msg_id bigserial, message jsonb);
CREATE FUNCTION pgmq.create(q text) RETURNS void LANGUAGE sql AS $$ SELECT $$;
CREATE FUNCTION pgmq.send(q text, m jsonb) RETURNS bigint LANGUAGE sql AS
  $$ INSERT INTO pgmq.messages (queue, message) VALUES (q, m) RETURNING msg_id $$;
CREATE FUNCTION pgmq.read(q text, vt int, n int) RETURNS TABLE (msg_id bigint, read_ct int, message jsonb)
  LANGUAGE sql AS $$ SELECT m.msg_id, 1, m.message FROM pgmq.messages m WHERE m.queue = q LIMIT n $$;
CREATE FUNCTION pgmq.delete(q text, i bigint) RETURNS boolean LANGUAGE sql AS
  $$ WITH d AS (DELETE FROM pgmq.messages m WHERE m.queue = q AND m.msg_id = i RETURNING 1)
     SELECT EXISTS (SELECT 1 FROM d) $$;

CREATE SCHEMA realtime;
CREATE TABLE realtime.messages (id bigserial, extension text);
ALTER TABLE realtime.messages ENABLE ROW LEVEL SECURITY;
CREATE FUNCTION realtime.topic() RETURNS text LANGUAGE sql STABLE AS $$ SELECT ''::text $$;

-- Created outside the migration files by the hosted email setup.
CREATE FUNCTION public.email_queue_dispatch() RETURNS void LANGUAGE sql SECURITY DEFINER AS $$ SELECT $$;

CREATE PUBLICATION supabase_realtime;
