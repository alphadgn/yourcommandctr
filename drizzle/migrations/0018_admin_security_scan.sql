CREATE OR REPLACE FUNCTION public.admin_security_scan()
RETURNS TABLE (check_key text, passed boolean, issue_count integer, items text)
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = ''
AS $$
BEGIN
  IF public.has_role(auth.uid(), 'admin'::public.app_role) IS NOT TRUE THEN
    RAISE EXCEPTION 'Only administrators can run a security scan' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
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
    SELECT 'admin_two_step', coalesce(pr.name, 'Unnamed')
      FROM public.user_roles u LEFT JOIN public.profiles pr ON pr.user_id = u.user_id
      WHERE u.role = 'admin' AND NOT EXISTS (
        SELECT 1 FROM auth.mfa_factors m WHERE m.user_id = u.user_id AND m.status::text = 'verified')
  )
  SELECT k.key, count(i.item) = 0, count(i.item)::integer, string_agg(i.item, ', ' ORDER BY i.item)
  FROM (VALUES ('table_access_rules', 1), ('open_writes', 2), ('visitor_actions', 3),
               ('phone_privacy', 4), ('admin_two_step', 5)) AS k (key, position)
  LEFT JOIN issues i ON i.key = k.key
  GROUP BY k.key, k.position
  ORDER BY k.position;
END;
$$;

REVOKE ALL ON FUNCTION public.admin_security_scan() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.admin_security_scan() TO authenticated, service_role;
