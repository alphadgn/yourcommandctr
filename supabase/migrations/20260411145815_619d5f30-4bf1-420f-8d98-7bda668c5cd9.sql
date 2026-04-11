
DROP POLICY IF EXISTS "Anyone can view visible businesses, parts stores, or title prov" ON public.businesses;

CREATE POLICY "Anyone can view visible businesses or service providers"
ON public.businesses
FOR SELECT
TO public
USING (
  visible_on_map = true
  OR type = 'parts_store'
  OR type IN ('title_service', 'title_company', 'insurance_provider')
);
