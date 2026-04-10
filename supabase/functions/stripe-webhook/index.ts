import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import Stripe from "https://esm.sh/stripe@18.5.0";
import { createClient } from "npm:@supabase/supabase-js@2.57.2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: corsHeaders });
  }

  const stripe = new Stripe(Deno.env.get("STRIPE_SECRET_KEY") || "", {
    apiVersion: "2025-08-27.basil",
  });

  const supabase = createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "",
    { auth: { persistSession: false } }
  );

  try {
    const body = await req.text();
    const sig = req.headers.get("stripe-signature");

    let event: Stripe.Event;

    // If we have a webhook secret, verify the signature
    const webhookSecret = Deno.env.get("STRIPE_WEBHOOK_SECRET");
    if (webhookSecret && sig) {
      event = stripe.webhooks.constructEvent(body, sig, webhookSecret);
    } else {
      event = JSON.parse(body) as Stripe.Event;
    }

    console.log(`[STRIPE-WEBHOOK] Event type: ${event.type}`);

    if (event.type === "checkout.session.completed") {
      const session = event.data.object as Stripe.Checkout.Session;
      const customerEmail = session.customer_email || session.customer_details?.email;

      if (customerEmail) {
        console.log(`[STRIPE-WEBHOOK] Activating subscription for: ${customerEmail}`);

        // Find the user by email
        const { data: userData } = await supabase.auth.admin.listUsers();
        const user = userData?.users?.find((u) => u.email === customerEmail);

        if (user) {
          // Activate all businesses owned by this user
          const { error } = await supabase
            .from("businesses")
            .update({ subscription_active: true })
            .eq("owner_id", user.id);

          if (error) {
            console.error(`[STRIPE-WEBHOOK] Error activating businesses: ${error.message}`);
          } else {
            console.log(`[STRIPE-WEBHOOK] Businesses activated for user: ${user.id}`);
          }
        }
      }
    }

    if (event.type === "customer.subscription.deleted" || event.type === "customer.subscription.updated") {
      const subscription = event.data.object as Stripe.Subscription;
      const customerId = subscription.customer as string;

      // Get customer email
      const customer = await stripe.customers.retrieve(customerId);
      if (customer && !customer.deleted && customer.email) {
        const isActive = subscription.status === "active";

        const { data: userData } = await supabase.auth.admin.listUsers();
        const user = userData?.users?.find((u) => u.email === customer.email);

        if (user) {
          await supabase
            .from("businesses")
            .update({ subscription_active: isActive })
            .eq("owner_id", user.id);

          console.log(`[STRIPE-WEBHOOK] Subscription ${isActive ? "activated" : "deactivated"} for: ${customer.email}`);
        }
      }
    }

    return new Response(JSON.stringify({ received: true }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 200,
    });
  } catch (error) {
    const msg = error instanceof Error ? error.message : String(error);
    console.error(`[STRIPE-WEBHOOK] Error: ${msg}`);
    return new Response(JSON.stringify({ error: msg }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 400,
    });
  }
});
