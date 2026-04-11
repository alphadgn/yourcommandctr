
-- Review responses table
CREATE TABLE public.review_responses (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  review_id uuid NOT NULL REFERENCES public.reviews(id) ON DELETE CASCADE,
  responder_id uuid NOT NULL,
  response text NOT NULL,
  created_at timestamp with time zone NOT NULL DEFAULT now(),
  updated_at timestamp with time zone NOT NULL DEFAULT now()
);

ALTER TABLE public.review_responses ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Anyone authenticated can view responses"
  ON public.review_responses FOR SELECT TO authenticated USING (true);

CREATE POLICY "Business owners can respond to their reviews"
  ON public.review_responses FOR INSERT TO authenticated
  WITH CHECK (
    auth.uid() = responder_id
    AND EXISTS (
      SELECT 1 FROM public.reviews r
      JOIN public.businesses b ON b.id = r.business_id
      WHERE r.id = review_id AND b.owner_id = auth.uid()
    )
  );

CREATE POLICY "Responders can update their responses"
  ON public.review_responses FOR UPDATE TO authenticated
  USING (auth.uid() = responder_id);

CREATE POLICY "Admins can manage all responses"
  ON public.review_responses FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role));

CREATE TRIGGER update_review_responses_updated_at
  BEFORE UPDATE ON public.review_responses
  FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

-- Blacklisted bidders table
CREATE TABLE public.blacklisted_bidders (
  id uuid NOT NULL DEFAULT gen_random_uuid() PRIMARY KEY,
  user_id uuid NOT NULL,
  reason text NOT NULL DEFAULT 'Insufficient funds during auction',
  blacklisted_at timestamp with time zone NOT NULL DEFAULT now(),
  reinstated_at timestamp with time zone,
  reinstated_by uuid,
  UNIQUE(user_id)
);

ALTER TABLE public.blacklisted_bidders ENABLE ROW LEVEL SECURITY;

CREATE POLICY "Admins can manage blacklist"
  ON public.blacklisted_bidders FOR ALL TO authenticated
  USING (has_role(auth.uid(), 'admin'::app_role));

CREATE POLICY "Users can view own blacklist status"
  ON public.blacklisted_bidders FOR SELECT TO authenticated
  USING (auth.uid() = user_id);
