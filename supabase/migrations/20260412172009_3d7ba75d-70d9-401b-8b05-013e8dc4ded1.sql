-- Restrict auction creation to dealers and admins only
DROP POLICY IF EXISTS "Authenticated users can create auctions" ON public.auctions;

CREATE POLICY "Dealers and admins can create auctions"
ON public.auctions FOR INSERT TO authenticated
WITH CHECK (
  auth.uid() = creator_id
  AND (has_role(auth.uid(), 'dealer'::app_role) OR has_role(auth.uid(), 'admin'::app_role))
);