CREATE TABLE public.phone_access_audit (
  id bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  occurred_at timestamptz NOT NULL DEFAULT clock_timestamp(),
  actor_id uuid NOT NULL,
  target_id uuid NOT NULL,
  action text NOT NULL CHECK (action IN ('masked', 'reveal')),
  reason text CHECK (reason IN ('account_support', 'account_security', 'auction_transaction', 'legal_compliance')),
  outcome text NOT NULL CHECK (outcome IN (
    'allowed', 'no_number', 'denied_not_admin', 'denied_own_account', 'denied_founder_unconfigured',
    'denied_not_founder', 'denied_invalid_reason', 'denied_mfa_failed', 'denied_mfa_required',
    'denied_mfa_stale', 'denied_mfa_reused', 'denied_no_target')),
  mfa_verified_at timestamptz
);
COMMENT ON TABLE public.phone_access_audit IS 'Append-only log of personal phone access attempts. Never holds phone numbers, tokens or free text.';

CREATE INDEX phone_access_audit_used_step_up_idx ON public.phone_access_audit (actor_id, mfa_verified_at)
  WHERE action = 'reveal' AND outcome IN ('allowed', 'no_number');

REVOKE ALL ON public.phone_access_audit FROM PUBLIC, anon, authenticated, service_role;
REVOKE ALL ON SEQUENCE public.phone_access_audit_id_seq FROM PUBLIC, anon, authenticated, service_role;
GRANT SELECT ON public.phone_access_audit TO service_role;
ALTER TABLE public.phone_access_audit ENABLE ROW LEVEL SECURITY;

CREATE FUNCTION public.keep_phone_access_audit()
RETURNS trigger LANGUAGE plpgsql SET search_path = '' AS $$
BEGIN
  RAISE EXCEPTION 'The phone access log cannot be changed' USING ERRCODE = '42501';
END $$;
REVOKE ALL ON FUNCTION public.keep_phone_access_audit() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER keep_phone_access_audit_rows BEFORE UPDATE OR DELETE ON public.phone_access_audit
  FOR EACH ROW EXECUTE FUNCTION public.keep_phone_access_audit();
CREATE TRIGGER keep_phone_access_audit_table BEFORE TRUNCATE ON public.phone_access_audit
  FOR EACH STATEMENT EXECUTE FUNCTION public.keep_phone_access_audit();

-- Backend only. p_founder comes from backend configuration and the sign-in facts
-- (p_aal, p_mfa_at) from a token the backend has already verified.
CREATE FUNCTION public.member_phone_access(
  p_actor uuid, p_target uuid, p_action text, p_reason text, p_founder uuid,
  p_step_up_failed boolean, p_aal text, p_mfa_at timestamptz)
RETURNS TABLE (result_outcome text, result_value text)
LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  v_reveal boolean := p_action = 'reveal';
  v_reason text;
  v_outcome text;
  v_value text;
  v_phone text;
  v_digits text;
BEGIN
  IF p_actor IS NULL OR p_target IS NULL OR p_action IS NULL OR p_action NOT IN ('masked', 'reveal') THEN
    RAISE EXCEPTION 'Invalid phone access request' USING ERRCODE = '22023';
  END IF;
  -- Anything outside the list is dropped, so typed text never reaches the log.
  IF v_reveal AND p_reason IN ('account_support', 'account_security', 'auction_transaction', 'legal_compliance') THEN
    v_reason := p_reason;
  END IF;
  -- One reveal per verification, also when two requests arrive together.
  IF v_reveal THEN
    PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(p_actor::text, 41));
  END IF;

  IF NOT EXISTS (SELECT 1 FROM public.user_roles r WHERE r.user_id = p_actor AND r.role = 'admin') THEN
    v_outcome := 'denied_not_admin';
  ELSIF p_actor = p_target THEN
    v_outcome := 'denied_own_account';
  ELSIF v_reveal AND p_founder IS NULL THEN
    v_outcome := 'denied_founder_unconfigured';
  ELSIF v_reveal AND p_actor <> p_founder THEN
    v_outcome := 'denied_not_founder';
  ELSIF v_reveal AND v_reason IS NULL THEN
    v_outcome := 'denied_invalid_reason';
  ELSIF v_reveal AND p_step_up_failed IS NOT FALSE THEN
    v_outcome := 'denied_mfa_failed';
  ELSIF v_reveal AND (p_aal IS DISTINCT FROM 'aal2' OR p_mfa_at IS NULL) THEN
    v_outcome := 'denied_mfa_required';
  ELSIF v_reveal AND (p_mfa_at < clock_timestamp() - interval '2 minutes'
                      OR p_mfa_at > clock_timestamp() + interval '30 seconds') THEN
    v_outcome := 'denied_mfa_stale';
  ELSIF v_reveal AND EXISTS (SELECT 1 FROM public.phone_access_audit a
                             WHERE a.actor_id = p_actor AND a.mfa_verified_at = p_mfa_at
                               AND a.action = 'reveal' AND a.outcome IN ('allowed', 'no_number')) THEN
    v_outcome := 'denied_mfa_reused';
  ELSE
    SELECT p.phone INTO v_phone FROM public.profiles p WHERE p.user_id = p_target LIMIT 1;
    IF NOT FOUND THEN
      v_outcome := 'denied_no_target';
    ELSIF NULLIF(btrim(v_phone), '') IS NULL THEN
      v_outcome := 'no_number';
    ELSE
      v_outcome := 'allowed';
      IF v_reveal THEN
        v_value := v_phone;
      ELSE
        -- Four digits of a very short entry would be most of it.
        v_digits := regexp_replace(v_phone, '[^0-9]', '', 'g');
        IF length(v_digits) >= 7 THEN
          v_value := right(v_digits, 4);
        END IF;
      END IF;
    END IF;
  END IF;

  -- Same transaction as the lookup: if this fails, nothing is returned.
  INSERT INTO public.phone_access_audit (actor_id, target_id, action, reason, outcome, mfa_verified_at)
  VALUES (p_actor, p_target, p_action, v_reason, v_outcome, CASE WHEN v_reveal THEN p_mfa_at END);

  result_outcome := v_outcome;
  result_value := v_value;
  RETURN NEXT;
END $$;

REVOKE ALL ON FUNCTION public.member_phone_access(uuid, uuid, text, text, uuid, boolean, text, timestamptz)
  FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.member_phone_access(uuid, uuid, text, text, uuid, boolean, text, timestamptz)
  TO service_role;
