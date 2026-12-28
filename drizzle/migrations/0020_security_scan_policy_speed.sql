ALTER POLICY "Administrators read security scans" ON public.security_scans
  USING ((select public.has_role((select auth.uid()), 'admin'::public.app_role)));