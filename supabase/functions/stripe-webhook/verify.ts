export type StripeVerifier = {
  webhooks: { constructEventAsync(body: string, signature: string, secret: string): Promise<unknown> };
  events: { retrieve(id: string): Promise<unknown> };
};

/**
 * Returns an event only when Stripe vouches for it. With a signing secret, the
 * signature must be valid. Without one, nothing in the request is trusted except
 * the event id, and the event is read back from Stripe.
 */
export async function verifiedStripeEvent<E>(
  stripe: StripeVerifier,
  body: string,
  signature: string | null,
  secret: string | undefined,
): Promise<E | null> {
  try {
    if (secret) {
      if (!signature) return null;
      return (await stripe.webhooks.constructEventAsync(body, signature, secret)) as E;
    }
    const id: unknown = JSON.parse(body)?.id;
    if (typeof id !== "string" || !/^evt_[A-Za-z0-9_]+$/.test(id)) return null;
    return (await stripe.events.retrieve(id)) as E;
  } catch {
    return null;
  }
}
