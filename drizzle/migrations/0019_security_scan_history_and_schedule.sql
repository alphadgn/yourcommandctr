CREATE TABLE public.security_scans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  ran_at timestamptz NOT NULL DEFAULT now(),
  source text NOT NULL CHECK (source IN ('manual', 'schedule')),
  results jsonb NOT NULL
);
CREATE INDEX security_scans_ran_at_idx ON public.security_scans (ran_at DESC);
REVOKE ALL ON public.security_scans FROM PUBLIC, anon, authenticated;
GRANT SELECT ON public.security_scans TO authenticated;
GRANT ALL ON public.security_scans TO service_role;
ALTER TABLE public.security_scans ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Administrators read security scans" ON public.security_scans
  FOR SELECT TO authenticated USING (public.has_role(auth.uid(), 'admin'::public.app_role));

-- The checks themselves. Internal: no member can call it.
CREATE FUNCTION public.security_scan_checks()
RETURNS TABLE (check_key text, passed boolean, issue_count integer, items text)
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = ''
AS $$
  WITH issues (key, item) AS (
    SELECT 'table_access_rules', c.relname::text
      FROM pg_catalog.pg_class c JOIN pg_catalog.pg_namespace n ON n.oid = c.relnamespace
      WHERE n.nspname = 'public' AND c.relkind IN ('r', 'p') AND NOT c.relrowsecurity
    UNION ALL
    SELECT 'open_writes', p.tablename::text || ' (' || p.policyname::text || ')'
      FROM pg_catalog.pg_policies p
      WHERE p.schemaname = 'public' AND p.permissive = 'PERMISSIVE' AND p.cmd <> 'SELECT'
        AND p.roles && ARRAY['public', 'anon', 'authenticated']::name[]
        AND (p.qual = 'true' OR p.with_check = 'true')
    UNION ALL
    SELECT 'visitor_actions', f.proname::text
      FROM pg_catalog.pg_proc f JOIN pg_catalog.pg_namespace n ON n.oid = f.pronamespace
      WHERE n.nspname = 'public' AND f.prosecdef
        AND f.prorettype <> 'pg_catalog.trigger'::pg_catalog.regtype
        AND pg_catalog.has_function_privilege('anon', f.oid, 'EXECUTE')
    UNION ALL
    SELECT 'phone_privacy', r.rolename
      FROM (VALUES ('anon'), ('authenticated')) AS r (rolename)
      WHERE pg_catalog.has_column_privilege(r.rolename::name, 'public.profiles', 'phone', 'SELECT')
    UNION ALL
    -- Counted, never named: saved history must not hold member details.
    SELECT 'admin_two_step', NULL
      FROM public.user_roles u
      WHERE u.role = 'admin' AND NOT EXISTS (
        SELECT 1 FROM auth.mfa_factors m WHERE m.user_id = u.user_id AND m.status::text = 'verified')
  )
  SELECT k.key, count(i.key) = 0, count(i.key)::integer, string_agg(i.item, ', ' ORDER BY i.item)
  FROM (VALUES ('table_access_rules', 1), ('open_writes', 2), ('visitor_actions', 3),
               ('phone_privacy', 4), ('admin_two_step', 5)) AS k (key, position)
  LEFT JOIN issues i ON i.key = k.key
  GROUP BY k.key, k.position
  ORDER BY k.position;
$$;
REVOKE ALL ON FUNCTION public.security_scan_checks() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.security_scan_checks() TO service_role;

-- Runs the checks and keeps the result. The app's server calls it on the schedule.
CREATE FUNCTION public.save_security_scan(_source text)
RETURNS jsonb
LANGUAGE sql SECURITY DEFINER SET search_path = ''
AS $$
  INSERT INTO public.security_scans (source, results)
  SELECT _source, jsonb_agg(to_jsonb(c)) FROM public.security_scan_checks() c
  RETURNING results;
$$;
REVOKE ALL ON FUNCTION public.save_security_scan(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.save_security_scan(text) TO service_role;

CREATE OR REPLACE FUNCTION public.admin_security_scan()
RETURNS TABLE (check_key text, passed boolean, issue_count integer, items text)
LANGUAGE plpgsql VOLATILE SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF public.has_role(auth.uid(), 'admin'::public.app_role) IS NOT TRUE THEN
    RAISE EXCEPTION 'Only administrators can run a security scan' USING ERRCODE = '42501';
  END IF;
  RETURN QUERY
    SELECT r.check_key, r.passed, r.issue_count, r.items
    FROM jsonb_to_recordset(public.save_security_scan('manual'))
      AS r (check_key text, passed boolean, issue_count integer, items text);
END;
$$;
