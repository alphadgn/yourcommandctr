// Who may see a member's personal phone number. No imports, so the app's tests can run it.
// The database function `member_phone_access` makes the decision and writes the log.

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** The founder is whoever FOUNDER_USER_ID names. Missing or malformed means nobody. */
export function founderIdFrom(raw: string | undefined | null): string | null {
  const value = raw?.trim();
  return value && UUID.test(value) ? value.toLowerCase() : null;
}

/**
 * Assurance level and time of the last authenticator code.
 * Only pass a token the auth server has just accepted: this reads it, it does not verify it.
 */
export function stepUpFrom(token: string): { aal: string | null; mfaAt: string | null } {
  try {
    const part = token.split('.')[1].replace(/-/g, '+').replace(/_/g, '/');
    const claims = JSON.parse(atob(part.padEnd(Math.ceil(part.length / 4) * 4, '=')));
    const times = (Array.isArray(claims.amr) ? claims.amr : [])
      .filter((entry: { method?: unknown; timestamp?: unknown }) => entry?.method === 'totp' && Number.isFinite(entry.timestamp))
      .map((entry: { timestamp: number }) => entry.timestamp);
    return {
      aal: typeof claims.aal === 'string' ? claims.aal : null,
      mfaAt: times.length ? new Date(Math.max(...times) * 1000).toISOString() : null,
    };
  } catch {
    return { aal: null, mfaAt: null };
  }
}

export type PhoneRequest =
  | { action: 'status' }
  | { action: 'masked'; userId: string }
  | { action: 'reveal'; userId: string; reason?: string; stepUpFailed?: boolean };

export interface LookupArgs {
  p_actor: string;
  p_target: string;
  p_action: 'masked' | 'reveal';
  p_reason: string | null;
  p_founder: string | null;
  p_step_up_failed: boolean;
  p_aal: string | null;
  p_mfa_at: string | null;
}

export interface PhoneAccessDeps {
  founderId: string | null;
  /** The signed-in account for this token, or null when the auth server refuses it. */
  getUserId(token: string): Promise<string | null>;
  isAdmin(userId: string): Promise<boolean>;
  /** Decides and logs in one transaction. Must throw when either part fails. */
  lookup(args: LookupArgs): Promise<{ outcome: string; value: string | null }>;
}

export async function handlePhoneAccess(
  token: string,
  request: PhoneRequest,
  deps: PhoneAccessDeps,
): Promise<{ status: number; body: Record<string, unknown> }> {
  const actor = await deps.getUserId(token);
  if (!actor) return { status: 401, body: { error: 'Invalid or expired session' } };

  if (request.action === 'status') {
    if (!(await deps.isAdmin(actor))) return { status: 403, body: { error: 'Administrator access required' } };
    return {
      status: 200,
      body: { canReveal: actor.toLowerCase() === deps.founderId, founderConfigured: deps.founderId !== null },
    };
  }

  const reveal = request.action === 'reveal';
  const stepUp = reveal ? stepUpFrom(token) : { aal: null, mfaAt: null };
  const { outcome, value } = await deps.lookup({
    p_actor: actor,
    p_target: request.userId,
    p_action: request.action,
    p_reason: request.action === 'reveal' ? request.reason ?? null : null,
    p_founder: deps.founderId,
    p_step_up_failed: request.action === 'reveal' && request.stepUpFailed === true,
    p_aal: stepUp.aal,
    p_mfa_at: stepUp.mfaAt,
  });

  if (outcome === 'allowed') {
    return { status: 200, body: reveal ? { outcome, phone: value } : { outcome, lastFour: value } };
  }
  return { status: outcome === 'no_number' ? 200 : 403, body: { outcome } };
}
