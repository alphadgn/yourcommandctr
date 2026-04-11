import { serve } from "https://deno.land/std@0.190.0/http/server.ts";
import { createClient } from "npm:@supabase/supabase-js@2.57.2";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type, x-supabase-client-platform, x-supabase-client-platform-version, x-supabase-client-runtime, x-supabase-client-runtime-version",
};

serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: corsHeaders });

  const supabaseAdmin = createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? ""
  );
  const supabaseClient = createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    Deno.env.get("SUPABASE_ANON_KEY") ?? ""
  );

  try {
    const authHeader = req.headers.get("Authorization")!;
    const token = authHeader.replace("Bearer ", "");
    const { data: { user } } = await supabaseClient.auth.getUser(token);
    if (!user) throw new Error("Not authenticated");

    const { public_token } = await req.json();
    if (!public_token) throw new Error("public_token is required");

    const PLAID_CLIENT_ID = Deno.env.get("PLAID_CLIENT_ID");
    const PLAID_SECRET = Deno.env.get("PLAID_SECRET");

    // Exchange public token for access token
    const exchangeRes = await fetch("https://sandbox.plaid.com/item/public_token/exchange", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ client_id: PLAID_CLIENT_ID, secret: PLAID_SECRET, public_token }),
    });
    const exchangeData = await exchangeRes.json();
    if (!exchangeRes.ok) throw new Error(`Plaid exchange error: ${JSON.stringify(exchangeData)}`);

    // Store access token in profiles (we'll use a dedicated field)
    await supabaseAdmin.from("profiles").update({
      // Store encrypted in a real app - for now store the token
      business_name: undefined, // don't touch other fields
    }).eq("user_id", user.id);

    // Get balance immediately
    const balanceRes = await fetch("https://sandbox.plaid.com/accounts/balance/get", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ client_id: PLAID_CLIENT_ID, secret: PLAID_SECRET, access_token: exchangeData.access_token }),
    });
    const balanceData = await balanceRes.json();
    if (!balanceRes.ok) throw new Error(`Plaid balance error: ${JSON.stringify(balanceData)}`);

    const totalBalance = balanceData.accounts?.reduce((sum: number, acc: any) => sum + (acc.balances?.available || 0), 0) || 0;

    // Store the access token and balance in the plaid_connections table
    await supabaseAdmin.from("plaid_connections").upsert({
      user_id: user.id,
      access_token: exchangeData.access_token,
      item_id: exchangeData.item_id,
      available_balance: totalBalance,
      last_balance_check: new Date().toISOString(),
    }, { onConflict: "user_id" });

    return new Response(JSON.stringify({ success: true, balance: totalBalance }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 500,
    });
  }
});
