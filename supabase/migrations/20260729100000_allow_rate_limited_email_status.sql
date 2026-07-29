-- The queue worker records provider throttling separately from ordinary send
-- failures. Keep that audit row instead of rejecting it against the original
-- status constraint.
ALTER TABLE public.email_send_log
  DROP CONSTRAINT IF EXISTS email_send_log_status_check;

ALTER TABLE public.email_send_log
  ADD CONSTRAINT email_send_log_status_check
  CHECK (
    status IN (
      'pending',
      'sent',
      'suppressed',
      'failed',
      'rate_limited',
      'bounced',
      'complained',
      'dlq'
    )
  );
