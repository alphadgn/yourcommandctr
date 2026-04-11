
-- Drop the old public SELECT policy
DROP POLICY "Anyone can view visible businesses or service providers" ON public.businesses;

-- Recreate with authenticated role only
CREATE POLICY "Authenticated users can view visible businesses or service providers"
  ON public.businesses FOR SELECT
  TO authenticated
  USING (
    (visible_on_map = true)
    OR (type = 'parts_store')
    OR (type = ANY (ARRAY['title_service', 'title_company', 'insurance_provider']))
  );
