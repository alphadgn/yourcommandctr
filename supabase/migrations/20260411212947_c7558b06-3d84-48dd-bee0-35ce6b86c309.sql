
-- Create a public view excluding sensitive fields (phone, location)
CREATE VIEW public.profiles_public
WITH (security_invoker = on) AS
  SELECT user_id, name, avatar_url, business_name
  FROM public.profiles;

-- Drop the old permissive SELECT policy
DROP POLICY "Authenticated users can view profiles" ON public.profiles;

-- Users can only read their own full profile
CREATE POLICY "Users can view their own profile"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

-- Admins can read all profiles
CREATE POLICY "Admins can view all profiles"
  ON public.profiles FOR SELECT
  TO authenticated
  USING (public.has_role(auth.uid(), 'admin'::app_role));
