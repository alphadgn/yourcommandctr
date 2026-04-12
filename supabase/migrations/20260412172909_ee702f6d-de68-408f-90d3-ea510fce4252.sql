
-- Create a secure view that excludes the access_token
CREATE OR REPLACE VIEW public.plaid_connections_safe
WITH (security_invoker = true)
AS
SELECT id, user_id, item_id, available_balance, last_balance_check, created_at, updated_at
FROM public.plaid_connections;

-- Drop the user-facing SELECT policies (keep admin policy)
DROP POLICY IF EXISTS "Users can view their own connection" ON public.plaid_connections;

-- Re-create a restrictive policy: only admins can SELECT from the raw table
-- (service_role key bypasses RLS, so edge functions still work)
-- Users read via the safe view instead
