
CREATE TABLE public.plaid_connections (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid NOT NULL UNIQUE,
  access_token text NOT NULL,
  item_id text NOT NULL,
  available_balance numeric NOT NULL DEFAULT 0,
  last_balance_check timestamp with time zone NOT NULL DEFAULT now(),
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

ALTER TABLE public.plaid_connections ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Users can view their own connection"
  ON public.plaid_connections FOR SELECT TO authenticated
  USING (auth.uid() = user_id);

CREATE POLICY "Admins can view all connections"
  ON public.plaid_connections FOR SELECT TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role));

CREATE TRIGGER update_plaid_connections_updated_at
  BEFORE UPDATE ON public.plaid_connections
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();
