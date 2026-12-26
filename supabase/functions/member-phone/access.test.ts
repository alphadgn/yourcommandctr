import { describe, expect, it, vi } from 'vitest';
import { founderIdFrom, handlePhoneAccess, stepUpFrom, type PhoneAccessDeps } from './access';

// Synthetic ids and tokens only.
const founder = '00000000-0000-4000-8000-000000000001';
const admin = '00000000-0000-4000-8000-000000000002';
const member = '00000000-0000-4000-8000-000000000003';
const token = (claims: object) => `x.${btoa(JSON.stringify(claims)).replace(/=+$/, '')}.y`;

const deps = (actor: string | null, over: Partial<PhoneAccessDeps> = {}): PhoneAccessDeps => ({
  founderId: founder,
  getUserId: async () => actor,
  isAdmin: async (id) => id === founder || id === admin,
  lookup: vi.fn(async () => ({ outcome: 'denied_not_founder', value: null })),
  ...over,
});

describe('member phone access', () => {
  it('has no founder unless the backend setting holds a valid account id', () => {
    for (const raw of [undefined, '', 'admin@example.test', 'true', `${founder},${admin}`]) {
      expect(founderIdFrom(raw)).toBeNull();
    }
    expect(founderIdFrom(` ${founder.toUpperCase()} `)).toBe(founder);
  });

  it('lets only the configured founder see the reveal controls, never an admin by role alone', async () => {
    const status = (actor: string, founderId: string | null) =>
      handlePhoneAccess('t', { action: 'status' }, deps(actor, { founderId }));
    expect((await status(founder, founder)).body.canReveal).toBe(true);
    expect((await status(admin, founder)).body.canReveal).toBe(false);
    expect((await status(admin, null)).body).toEqual({ canReveal: false, founderConfigured: false });
    expect((await status(member, founder)).status).toBe(403);
  });

  it('refuses a session the auth server does not accept, before any lookup', async () => {
    const d = deps(null);
    const result = await handlePhoneAccess('t', { action: 'reveal', userId: member, reason: 'account_support' }, d);
    expect(result.status).toBe(401);
    expect(d.lookup).not.toHaveBeenCalled();
  });

  it('counts only an authenticator code as step-up and takes the newest', () => {
    expect(stepUpFrom(token({ aal: 'aal1', amr: [{ method: 'password', timestamp: 100 }] }))).toEqual({ aal: 'aal1', mfaAt: null });
    expect(stepUpFrom(token({ aal: 'aal2', amr: [{ method: 'totp', timestamp: 100 }, { method: 'totp', timestamp: 200 }] })))
      .toEqual({ aal: 'aal2', mfaAt: new Date(200_000).toISOString() });
    expect(stepUpFrom('not-a-token')).toEqual({ aal: null, mfaAt: null });
  });

  it('takes the actor and founder from the server, not from the request', async () => {
    const lookup = vi.fn(async () => ({ outcome: 'denied_not_founder', value: null }));
    const forged = { action: 'reveal', userId: member, reason: 'account_support', p_actor: founder, p_founder: admin } as never;
    await handlePhoneAccess(token({ aal: 'aal1' }), forged, deps(admin, { lookup }));
    expect(lookup).toHaveBeenCalledWith(expect.objectContaining({ p_actor: admin, p_founder: founder, p_aal: 'aal1' }));
  });

  it('returns no number with a refusal', async () => {
    const result = await handlePhoneAccess('t', { action: 'reveal', userId: member },
      deps(admin, { lookup: async () => ({ outcome: 'denied_not_founder', value: '5550100200' }) }));
    expect(result).toEqual({ status: 403, body: { outcome: 'denied_not_founder' } });
  });

  it('shows nothing when the lookup or its log entry fails', async () => {
    const failing = deps(founder, { lookup: async () => { throw new Error('log failed'); } });
    await expect(handlePhoneAccess('t', { action: 'reveal', userId: member, reason: 'account_support' }, failing)).rejects.toThrow();
  });
});
