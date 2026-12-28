CREATE FUNCTION public.discard_personal_phone()
RETURNS trigger LANGUAGE plpgsql SET search_path = ''
AS $$ BEGIN NEW.phone := NULL; RETURN NEW; END; $$;
REVOKE ALL ON FUNCTION public.discard_personal_phone() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER discard_personal_phone BEFORE INSERT OR UPDATE ON public.profiles
  FOR EACH ROW EXECUTE FUNCTION public.discard_personal_phone();

COMMENT ON COLUMN public.profiles.phone IS 'DEPRECATED: personal numbers are not kept; business numbers live on businesses.phone.';
COMMENT ON TABLE public.phone_access_audit IS 'DEPRECATED: history of past personal phone views. Personal numbers are no longer kept.';

CREATE OR REPLACE FUNCTION public.security_scan_checks()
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
    -- Counted, never named: saved history must not hold member details.
    SELECT 'admin_two_step', NULL
      FROM public.user_roles u
      WHERE u.role = 'admin' AND NOT EXISTS (
        SELECT 1 FROM auth.mfa_factors m WHERE m.user_id = u.user_id AND m.status::text = 'verified')
  )
  SELECT k.key, count(i.key) = 0, count(i.key)::integer, string_agg(i.item, ', ' ORDER BY i.item)
  FROM (VALUES ('table_access_rules', 1), ('open_writes', 2), ('visitor_actions', 3),
               ('admin_two_step', 4)) AS k (key, position)
  LEFT JOIN issues i ON i.key = k.key
  GROUP BY k.key, k.position
  ORDER BY k.position;
$$;