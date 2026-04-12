
-- Consolidate title_company into title_service
UPDATE public.businesses SET type = 'title_service' WHERE type = 'title_company';

-- Add search radius preference to profiles
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS search_radius_miles integer NOT NULL DEFAULT 100;

-- Allow public (unauthenticated) users to view all businesses
DROP POLICY IF EXISTS "Authenticated users can view visible businesses or service prov" ON public.businesses;
CREATE POLICY "Anyone can view businesses" ON public.businesses FOR SELECT USING (true);

-- Allow public to view reviews
DROP POLICY IF EXISTS "Anyone authenticated can view reviews" ON public.reviews;
CREATE POLICY "Anyone can view reviews" ON public.reviews FOR SELECT USING (true);

-- Allow public to view review responses
DROP POLICY IF EXISTS "Anyone authenticated can view responses" ON public.review_responses;
CREATE POLICY "Anyone can view review responses" ON public.review_responses FOR SELECT USING (true);
