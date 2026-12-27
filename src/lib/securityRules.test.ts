import { describe, it, expect, vi } from 'vitest';
import { isApprovedHost } from '../../supabase/functions/_shared/media-policy';
import { trustedOrigin, PRIMARY_ORIGIN } from '../../supabase/functions/_shared/origins';
import { redactEmails } from '../../supabase/functions/_shared/redact';
import { verifiedStripeEvent } from '../../supabase/functions/stripe-webhook/verify';

const stripe = () => ({
  webhooks: { constructEventAsync: vi.fn(async (_b: string, sig: string) => { if (sig !== 'good') throw new Error('bad'); return { id: 'evt_signed' }; }) },
  events: { retrieve: vi.fn(async (id: string) => { if (id !== 'evt_real') throw new Error('missing'); return { id, type: 'from-stripe' }; }) },
});

describe('security rules', () => {
  it('only approved dealers and brokers may host', () => {
    expect(isApprovedHost([{ role: 'dealer' }])).toBe(true);
    expect(isApprovedHost([{ role: 'admin' }])).toBe(false);
    expect(isApprovedHost([{ role: 'broker', auction_host_approved: true }])).toBe(true);
    expect(isApprovedHost([{ role: 'broker', auction_host_approved: false }])).toBe(false);
    expect(isApprovedHost([{ role: 'customer', auction_host_approved: true }])).toBe(false);
    expect(isApprovedHost([{ role: 'customer' }, { role: 'broker' }])).toBe(false);
    expect(isApprovedHost([])).toBe(false);
  });
  it('revoking approval immediately removes broker publishing eligibility', () => {
    expect(isApprovedHost([{role:'broker',auction_host_approved:true}])).toBe(true);
    expect(isApprovedHost([{role:'broker',auction_host_approved:false}])).toBe(false);
    expect(isApprovedHost(null)).toBe(false);
  });
  it('payment pages return only to the app\'s own addresses', () => {
    expect(trustedOrigin('https://www.yourautocc.pro')).toBe('https://www.yourautocc.pro');
    expect(trustedOrigin('https://yourautocc.pro.evil.example')).toBe(PRIMARY_ORIGIN);
    expect(trustedOrigin(null)).toBe(PRIMARY_ORIGIN);
  });
  it('email addresses are removed from log text', () => {
    expect(redactEmails(new Error('send to jane.doe+x@example.co.uk failed'))).toBe('send to [email] failed');
    expect(redactEmails({ to: 'a@b.io' })).not.toContain('a@b.io');
  });
  it('a signing secret makes a valid signature mandatory', async () => {
    const s = stripe();
    expect(await verifiedStripeEvent(s, '{"id":"evt_real"}', null, 'whsec')).toBeNull();
    expect(await verifiedStripeEvent(s, '{"id":"evt_real"}', 'forged', 'whsec')).toBeNull();
    expect(await verifiedStripeEvent(s, '{}', 'good', 'whsec')).toEqual({ id: 'evt_signed' });
    expect(s.events.retrieve).not.toHaveBeenCalled();
  });
  it('without a secret only Stripe\'s own copy of an event is used', async () => {
    const forged = JSON.stringify({ id: 'evt_fake', type: 'checkout.session.completed' });
    expect(await verifiedStripeEvent(stripe(), forged, null, undefined)).toBeNull();
    expect(await verifiedStripeEvent(stripe(), '{"type":"x"}', null, undefined)).toBeNull();
    expect(await verifiedStripeEvent(stripe(), '{"id":"evt_real","type":"claimed"}', null, undefined)).toEqual({ id: 'evt_real', type: 'from-stripe' });
  });
});
