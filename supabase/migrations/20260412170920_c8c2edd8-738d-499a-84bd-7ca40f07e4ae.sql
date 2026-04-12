
-- 1. Fix bids: restrict SELECT to authenticated users only
DROP POLICY IF EXISTS "Anyone can view bids" ON public.bids;
CREATE POLICY "Authenticated users can view bids"
ON public.bids FOR SELECT TO authenticated
USING (true);

-- 2. Fix user_roles: add restrictive INSERT policy (only admins)
CREATE POLICY "Only admins can insert roles"
ON public.user_roles FOR INSERT TO authenticated
WITH CHECK (has_role(auth.uid(), 'admin'::app_role));

-- Also add restrictive UPDATE and DELETE for non-admins
CREATE POLICY "Only admins can update roles"
ON public.user_roles FOR UPDATE TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Only admins can delete roles"
ON public.user_roles FOR DELETE TO authenticated
USING (has_role(auth.uid(), 'admin'::app_role));

-- 3. Fix messages: restrict SELECT to authenticated users
DROP POLICY IF EXISTS "Anyone can view messages" ON public.messages;
CREATE POLICY "Authenticated users can view messages"
ON public.messages FOR SELECT TO authenticated
USING (true);

-- 4. Fix businesses: replace owner ALL policy with granular policies that protect subscription_active
DROP POLICY IF EXISTS "Owners can manage their businesses" ON public.businesses;

CREATE POLICY "Owners can view their businesses"
ON public.businesses FOR SELECT TO authenticated
USING (auth.uid() = owner_id);

CREATE POLICY "Owners can insert their businesses"
ON public.businesses FOR INSERT TO authenticated
WITH CHECK (auth.uid() = owner_id);

CREATE POLICY "Owners can update their businesses (non-subscription fields)"
ON public.businesses FOR UPDATE TO authenticated
USING (auth.uid() = owner_id)
WITH CHECK (
  auth.uid() = owner_id
  AND subscription_active = (SELECT b.subscription_active FROM public.businesses b WHERE b.id = businesses.id)
  AND visible_on_map = (SELECT b.visible_on_map FROM public.businesses b WHERE b.id = businesses.id)
);

CREATE POLICY "Owners can delete their businesses"
ON public.businesses FOR DELETE TO authenticated
USING (auth.uid() = owner_id);
