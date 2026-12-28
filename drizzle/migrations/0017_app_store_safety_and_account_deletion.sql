CREATE TABLE public.content_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id uuid NOT NULL DEFAULT auth.uid(),
  target_type text NOT NULL CHECK (target_type IN ('message','review','review_response')),
  target_id uuid NOT NULL,
  reported_user_id uuid NOT NULL,
  content_snapshot text,
  reason text NOT NULL CHECK (reason IN ('harassment','hate','sexual','violence','scam','other')),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','removed','dismissed')),
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  resolved_by uuid,
  UNIQUE (reporter_id, target_type, target_id)
);
CREATE INDEX content_reports_status_idx ON public.content_reports (status, created_at DESC);
REVOKE ALL ON public.content_reports FROM anon, authenticated;
GRANT SELECT ON public.content_reports TO authenticated;
GRANT INSERT (target_type, target_id, reason) ON public.content_reports TO authenticated;
GRANT UPDATE (status) ON public.content_reports TO authenticated;
GRANT ALL ON public.content_reports TO service_role;
ALTER TABLE public.content_reports ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Reporters and admins read reports" ON public.content_reports FOR SELECT TO authenticated
  USING (reporter_id = (SELECT auth.uid()) OR (SELECT public.has_role((SELECT auth.uid()), 'admin')));
CREATE POLICY "Members file reports" ON public.content_reports FOR INSERT TO authenticated
  WITH CHECK (reporter_id = (SELECT auth.uid())
    AND EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = (SELECT auth.uid())));
CREATE POLICY "Admins close reports" ON public.content_reports FOR UPDATE TO authenticated
  USING ((SELECT public.has_role((SELECT auth.uid()), 'admin')))
  WITH CHECK ((SELECT public.has_role((SELECT auth.uid()), 'admin')));

-- The reported author and text come from the post itself, never from the reporter.
CREATE FUNCTION public.fill_content_report() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE author uuid; body text;
BEGIN
  IF NEW.target_type = 'message' THEN
    SELECT m.user_id, m.content INTO author, body FROM public.messages m WHERE m.id = NEW.target_id;
  ELSIF NEW.target_type = 'review' THEN
    SELECT r.user_id, r.comment INTO author, body FROM public.reviews r WHERE r.id = NEW.target_id;
  ELSE
    SELECT r.responder_id, r.response INTO author, body FROM public.review_responses r WHERE r.id = NEW.target_id;
  END IF;
  IF author IS NULL THEN
    RAISE EXCEPTION 'That post no longer exists' USING ERRCODE = 'PT404';
  END IF;
  IF author = NEW.reporter_id THEN
    RAISE EXCEPTION 'You cannot report your own post' USING ERRCODE = 'PT422';
  END IF;
  NEW.reported_user_id := author;
  NEW.content_snapshot := body;
  NEW.status := 'open';
  NEW.created_at := now();
  NEW.resolved_at := NULL;
  NEW.resolved_by := NULL;
  RETURN NEW;
END $$;
CREATE TRIGGER fill_content_report BEFORE INSERT ON public.content_reports
  FOR EACH ROW EXECUTE FUNCTION public.fill_content_report();

CREATE FUNCTION public.notify_content_report() RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
BEGIN
  BEGIN
    INSERT INTO public.notifications (user_id, type, content)
    SELECT r.user_id, 'security', 'A member reported a post. Review it under Admin, Reports.'
    FROM public.user_roles r WHERE r.role = 'admin';
  EXCEPTION WHEN OTHERS THEN
    RAISE WARNING 'report notification failed';
  END;
  RETURN NULL;
END $$;
CREATE TRIGGER notify_content_report AFTER INSERT ON public.content_reports
  FOR EACH ROW EXECUTE FUNCTION public.notify_content_report();

CREATE FUNCTION public.stamp_report_resolution() RETURNS trigger LANGUAGE plpgsql SET search_path TO '' AS $$
BEGIN
  IF NEW.status IS DISTINCT FROM OLD.status THEN
    NEW.resolved_at := now();
    NEW.resolved_by := (SELECT auth.uid());
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER stamp_report_resolution BEFORE UPDATE ON public.content_reports
  FOR EACH ROW EXECUTE FUNCTION public.stamp_report_resolution();

CREATE TABLE public.user_blocks (
  blocker_id uuid NOT NULL DEFAULT auth.uid(),
  blocked_id uuid NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (blocker_id, blocked_id),
  CHECK (blocker_id <> blocked_id)
);
REVOKE ALL ON public.user_blocks FROM anon, authenticated;
GRANT SELECT, DELETE ON public.user_blocks TO authenticated;
GRANT INSERT (blocked_id) ON public.user_blocks TO authenticated;
GRANT ALL ON public.user_blocks TO service_role;
ALTER TABLE public.user_blocks ENABLE ROW LEVEL SECURITY;
CREATE POLICY "Members read own blocks" ON public.user_blocks FOR SELECT TO authenticated
  USING (blocker_id = (SELECT auth.uid()));
CREATE POLICY "Members add own blocks" ON public.user_blocks FOR INSERT TO authenticated
  WITH CHECK (blocker_id = (SELECT auth.uid())
    AND EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = (SELECT auth.uid())));
CREATE POLICY "Members remove own blocks" ON public.user_blocks FOR DELETE TO authenticated
  USING (blocker_id = (SELECT auth.uid()));

-- Short list of slurs and explicit words, matched as whole words.
CREATE FUNCTION public.refuse_objectionable_text() RETURNS trigger LANGUAGE plpgsql SET search_path TO '' AS $$
DECLARE body text := to_jsonb(NEW) ->> TG_ARGV[0];
BEGIN
  IF coalesce(body, '') ~* '\y(nigg(er|a)s?|fagg?ots?|kikes?|cunts?|(mother)?fuck(s|ed|er|ers|ing)?)\y' THEN
    RAISE EXCEPTION 'This post includes language that is not allowed.' USING ERRCODE = 'PT422';
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER refuse_objectionable_text BEFORE INSERT OR UPDATE OF content ON public.messages
  FOR EACH ROW EXECUTE FUNCTION public.refuse_objectionable_text('content');
CREATE TRIGGER refuse_objectionable_text BEFORE INSERT OR UPDATE OF comment ON public.reviews
  FOR EACH ROW EXECUTE FUNCTION public.refuse_objectionable_text('comment');
CREATE TRIGGER refuse_objectionable_text BEFORE INSERT OR UPDATE OF response ON public.review_responses
  FOR EACH ROW EXECUTE FUNCTION public.refuse_objectionable_text('response');

-- Why an account cannot be deleted right now, or NULL.
CREATE FUNCTION public.account_deletion_blocker(p_user_id uuid) RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path TO '' AS $$
  SELECT CASE
    WHEN EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = p_user_id AND r.role = 'admin')
      THEN 'Administrator accounts cannot be deleted here. Another administrator must remove your admin access first.'
    WHEN EXISTS (
      SELECT 1 FROM public.auctions a
      JOIN public.vehicles v ON v.auction_id = a.id
      WHERE a.status NOT IN ('ended','cancelled','canceled') AND a.end_time > now()
        AND p_user_id = (SELECT b.user_id FROM public.bids b WHERE b.vehicle_id = v.id ORDER BY b.amount DESC, b.created_at LIMIT 1))
      THEN 'You hold the highest bid in an auction that has not ended. You can delete your account after it ends.'
    WHEN EXISTS (
      SELECT 1 FROM public.auctions a
      JOIN public.vehicles v ON v.auction_id = a.id
      JOIN public.bids b ON b.vehicle_id = v.id
      WHERE a.creator_id = p_user_id AND a.status NOT IN ('ended','cancelled','canceled') AND a.end_time > now())
      THEN 'Your auction has bids and has not ended. You can delete your account after it ends.'
  END
$$;

-- Removes a member's personal data in one transaction. Backend only. The sign-in record is retired separately.
CREATE FUNCTION public.erase_account(p_user_id uuid) RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path TO '' AS $$
DECLARE blocker text; address text;
BEGIN
  IF p_user_id IS NULL THEN
    RAISE EXCEPTION 'An account is required' USING ERRCODE = 'PT422';
  END IF;
  -- Bid placement locks the auction row, so the check below cannot be raced on these auctions.
  PERFORM 1 FROM public.auctions a
   WHERE a.creator_id = p_user_id
      OR EXISTS (SELECT 1 FROM public.vehicles v JOIN public.bids b ON b.vehicle_id = v.id
                 WHERE v.auction_id = a.id AND b.user_id = p_user_id)
   FOR UPDATE;
  blocker := public.account_deletion_blocker(p_user_id);
  IF blocker IS NOT NULL THEN
    RAISE EXCEPTION '%', blocker USING ERRCODE = 'PT409';
  END IF;
  SELECT u.email INTO address FROM auth.users u WHERE u.id = p_user_id;

  DELETE FROM public.user_roles WHERE user_id = p_user_id;
  DELETE FROM public.auctions
   WHERE creator_id = p_user_id AND status NOT IN ('ended','cancelled','canceled') AND end_time > now();
  DELETE FROM public.media_host_leases WHERE user_id = p_user_id;
  DELETE FROM public.media_request_limits WHERE user_id = p_user_id;
  DELETE FROM public.review_responses
   WHERE responder_id = p_user_id
      OR review_id IN (SELECT r.id FROM public.reviews r JOIN public.businesses b ON b.id = r.business_id WHERE b.owner_id = p_user_id);
  DELETE FROM public.reviews
   WHERE user_id = p_user_id
      OR business_id IN (SELECT b.id FROM public.businesses b WHERE b.owner_id = p_user_id);
  DELETE FROM public.businesses WHERE owner_id = p_user_id;
  DELETE FROM public.messages WHERE user_id = p_user_id;
  DELETE FROM public.notifications WHERE user_id = p_user_id;
  DELETE FROM public.plaid_connections WHERE user_id = p_user_id;
  DELETE FROM public.user_blocks WHERE blocker_id = p_user_id OR blocked_id = p_user_id;
  UPDATE public.content_reports SET content_snapshot = NULL WHERE reported_user_id = p_user_id;
  DELETE FROM public.email_send_log WHERE recipient_email = address;
  DELETE FROM public.email_unsubscribe_tokens WHERE email = address;
  DELETE FROM public.profiles WHERE user_id = p_user_id;
END $$;

REVOKE ALL ON FUNCTION public.fill_content_report(), public.notify_content_report(),
  public.account_deletion_blocker(uuid), public.erase_account(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.account_deletion_blocker(uuid), public.erase_account(uuid) TO service_role;
