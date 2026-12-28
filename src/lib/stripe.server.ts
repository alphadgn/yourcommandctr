import Stripe from "stripe";
import { secret } from "./backend.server";

export function stripeClient() {
  const key = secret("STRIPE_SECRET_KEY");
  if (!key) throw new Error("STRIPE_SECRET_KEY is not set");
  // The fetch client works on the hosting runtime, which has no Node http module.
  return new Stripe(key, { apiVersion: "2025-08-27.basil", httpClient: Stripe.createFetchHttpClient() });
}
