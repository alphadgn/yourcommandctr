import { createClient } from "npm:@supabase/supabase-js@2.57.2";
import Stripe from "https://esm.sh/stripe@18.5.0";
import { redactEmails } from "../_shared/redact.ts";
import { deleteAccount, type DeletionDeps } from "./handler.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

const respond = (body: unknown, status: number) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json", "Cache-Control": "no-store" },
  });

const url = () => Deno.env.get("SUPABASE_URL") ?? "";
const admin = () =>
  createClient(url(), Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "", { auth: { persistSession: false } });

function dependencies(): DeletionDeps {
  const db = admin();
  const must = <T>({ data, error }: { data: T; error: unknown }) => {
    if (error) throw error;
    return data;
  };
  return {
    async authenticate(token) {
      const { data } = await db.auth.getUser(token);
      return data.user?.email ? { id: data.user.id, email: data.user.email } : null;
    },
    async verifyPassword(email, password) {
      const client = createClient(url(), Deno.env.get("SUPABASE_ANON_KEY") ?? "", { auth: { persistSession: false } });
      const { error } = await client.auth.signInWithPassword({ email, password });
      return !error;
    },
    async blocker(userId) {
      return must(await db.rpc("account_deletion_blocker", { p_user_id: userId })) as string | null;
    },
    async cancelSubscriptions(email) {
      const key = Deno.env.get("STRIPE_SECRET_KEY");
      if (!key) throw new Error("Billing is not configured");
      const stripe = new Stripe(key, { apiVersion: "2025-08-27.basil" });
      for await (const customer of stripe.customers.list({ email, limit: 100 })) {
        for await (const sub of stripe.subscriptions.list({ customer: customer.id, status: "all", limit: 100 })) {
          if (sub.status !== "canceled" && sub.status !== "incomplete_expired") {
            await stripe.subscriptions.cancel(sub.id);
          }
        }
      }
    },
    // Best effort: erasing our stored token ends our access even if Plaid is unreachable.
    async disconnectBank(userId) {
      const rows = must(await db.from("plaid_connections").select("access_token").eq("user_id", userId));
      for (const row of rows ?? []) {
        try {
          const response = await fetch("https://sandbox.plaid.com/item/remove", {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              client_id: Deno.env.get("PLAID_CLIENT_ID"),
              secret: Deno.env.get("PLAID_SECRET"),
              access_token: row.access_token,
            }),
          });
          if (!response.ok) console.warn("[DELETE-ACCOUNT] bank disconnect refused", response.status);
        } catch {
          console.warn("[DELETE-ACCOUNT] bank disconnect unreachable");
        }
      }
    },
    async removeFiles(userId) {
      const bucket = db.storage.from("avatars");
      for (;;) {
        const files = must(await bucket.list(userId, { limit: 100 }));
        if (!files?.length) return;
        const removed = must(await bucket.remove(files.map((file) => `${userId}/${file.name}`)));
        if (!removed?.length) throw new Error("Files could not be removed");
      }
    },
    async eraseData(userId) {
      must(await db.rpc("erase_account", { p_user_id: userId }));
    },
    // Soft delete keeps bid and auction history intact while the sign-in and email are retired.
    async retireSignIn(userId) {
      const { error } = await db.auth.admin.deleteUser(userId, true);
      if (error) throw error;
    },
  };
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: corsHeaders });
  if (req.method !== "POST") return respond({ error: "Method not allowed" }, 405);
  const authorization = req.headers.get("Authorization");
  const token = authorization?.startsWith("Bearer ") ? authorization.slice(7) : null;
  try {
    const input = await req.json().catch(() => null);
    const result = await deleteAccount(dependencies(), token, input);
    return respond(result.body, result.status);
  } catch (error) {
    console.error(`[DELETE-ACCOUNT] ${redactEmails(error)}`);
    return respond({ error: "Account deletion is unavailable. Try again shortly." }, 500);
  }
});
