import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@18.5.0";
import { createClient } from "npm:@supabase/supabase-js@2.57.2";
import { redactEmails } from "../_shared/redact.ts";
import { verifiedStripeEvent } from "./verify.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const respond = (body: Record<string, unknown>, status = 200) =>
  new Response(JSON.stringify(body), {
    headers: { ...corsHeaders, "Content-Type": "application/json" },
    status,
  });

const SUBSCRIPTION_EVENTS = new Set([
  "checkout.session.completed",
  "customer.subscription.updated",
  "customer.subscription.deleted",
]);

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }
  if (req.method !== "POST") return respond({ error: "Method not allowed" }, 405);

  const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY") || "", {
    apiVersion: "2025-08-27.basil",
  });

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
    { auth: { persistSession: false } }
  );

  try {
    const event = await verifiedStripeEvent<Stripe.Event>(
      stripe,
      await req.text(),
      req.headers.get("stripe-signature"),
      Deno.env.get("STRIPE_WEBHOOK_SECRET"),
    );
    if (!event) return respond({ error: "Unverified event" }, 400);

    console.log(`[STRIPE-WEBHOOK] Event type: ${event.type}`);
    if (!SUBSCRIPTION_EVENTS.has(event.type)) return respond({ received: true });

    const { customer: ref } = event.data.object as Stripe.Checkout.Session | Stripe.Subscription;
    const customerId = typeof ref === "string" ? ref : ref?.id;
    if (!customerId) return respond({ received: true });

    const customer = await stripe.customers.retrieve(customerId);
    if (customer.deleted || !customer.email) return respond({ received: true });

    // Use Stripe's current state, so a late or repeated event cannot re-activate.
    const active = await stripe.subscriptions.list({ customer: customerId, status: "active", limit: 1 });
    const isActive = active.data.length > 0;

    // Walk all pages without logging account details.
    let user: { id: string } | undefined;
    for (let page = 1; !user; page++) {
      const { data, error } = await supabase.auth.admin.listUsers({ page, perPage: 100 });
      if (error) throw new Error('Account lookup failed');
      user = data.users.find((u) => u.email === customer.email);
      if (!data.users.length || !data.nextPage) break;
    }
    if (user) {
      const { error } = await supabase
        .from("businesses")
        .update({ subscription_active: isActive })
        .eq("owner_id", user.id);
      if (error) throw new Error(error.message);
      console.log(`[STRIPE-WEBHOOK] Subscription ${isActive ? "activated" : "deactivated"} for user: ${user.id}`);
    }

    return respond({ received: true });
  } catch (error) {
    console.error(`[STRIPE-WEBHOOK] Error: ${redactEmails(error)}`);
    return respond({ error: "Webhook processing failed" }, 500);
  }
});
