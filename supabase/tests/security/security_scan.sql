-- The administrator's on-demand security scan. Runs after authorization.sql (uses its helpers).
\set ON_ERROR_STOP on
SET client_min_messages = notice;

RESET ROLE;
CREATE TABLE public.scan_probe (id int);
SET ROLE authenticated;
SELECT t.act('dealer');
SELECT t.denied('members cannot run the security scan', 'SELECT * FROM public.admin_security_scan()', 'Only administrators');
SELECT t.act('admin');
SELECT t.ok('the scan reports all five checks', (SELECT count(*) FROM public.admin_security_scan()) = 5);
SELECT t.ok('a table without access rules is flagged',
  (SELECT NOT passed AND items LIKE '%scan_probe%' FROM public.admin_security_scan() WHERE check_key = 'table_access_rules'));
SELECT t.ok('an administrator without two-step verification is flagged',
  (SELECT NOT passed FROM public.admin_security_scan() WHERE check_key = 'admin_two_step'));
RESET ROLE;
DROP TABLE public.scan_probe;
INSERT INTO auth.mfa_factors (user_id, status) SELECT user_id, 'verified' FROM public.user_roles WHERE role = 'admin';
SET ROLE authenticated;
SELECT t.act('admin');
SELECT t.ok('fixed problems pass on the next scan',
  (SELECT bool_and(passed) FROM public.admin_security_scan() WHERE check_key IN ('table_access_rules', 'admin_two_step')));
RESET ROLE;
DELETE FROM auth.mfa_factors;
\echo ALL SECURITY SCAN TESTS PASSED
