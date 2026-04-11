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

    const { bid_amount, vehicle_id } = await req.json();
    if (!bid_amount || !vehicle_id) throw new Error("bid_amount and vehicle_id are required");

    // Check if user is blacklisted
    const { data: blacklist } = await supabaseAdmin.from("blacklisted_bidders")
      .select("*").eq("user_id", user.id).is("reinstated_at", null).limit(1);
    
    if (blacklist && blacklist.length > 0) {
      return new Response(JSON.stringify({ 
        error: "Your account is blacklisted from bidding. Contact admin for review.",
        blacklisted: true 
      }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 403,
      });
    }

    // Check if user has connected bank account
    const { data: connection } = await supabaseAdmin.from("plaid_connections")
      .select("*").eq("user_id", user.id).limit(1);
    
    if (!connection || connection.length === 0) {
      return new Response(JSON.stringify({ 
        error: "You must connect a bank account before bidding.",
        needs_bank: true 
      }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 400,
      });
    }

    const plaidConn = connection[0];
    const PLAID_CLIENT_ID = Deno.env.get("PLAID_CLIENT_ID");
    const PLAID_SECRET = Deno.env.get("PLAID_SECRET");

    // Get fresh balance from Plaid
    const balanceRes = await fetch("https://sandbox.plaid.com/accounts/balance/get", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ 
        client_id: PLAID_CLIENT_ID, 
        secret: PLAID_SECRET, 
        access_token: plaidConn.access_token 
      }),
    });
    const balanceData = await balanceRes.json();
    if (!balanceRes.ok) throw new Error(`Balance check failed`);

    const totalBalance = balanceData.accounts?.reduce(
      (sum: number, acc: any) => sum + (acc.balances?.available || 0), 0
    ) || 0;

    // Update stored balance
    await supabaseAdmin.from("plaid_connections").update({
      available_balance: totalBalance,
      last_balance_check: new Date().toISOString(),
    }).eq("user_id", user.id);

    // Check if user has sufficient funds
    if (totalBalance < bid_amount) {
      return new Response(JSON.stringify({ 
        error: `Insufficient funds. Your available balance is $${totalBalance.toLocaleString()} but your bid is $${bid_amount.toLocaleString()}.`,
        insufficient_funds: true,
        balance: totalBalance 
      }), {
        headers: { ...corsHeaders, "Content-Type": "application/json" },
        status: 400,
      });
    }

    // Place the bid
    const { error: bidError } = await supabaseAdmin.from("bids").insert({
      user_id: user.id,
      vehicle_id,
      amount: bid_amount,
    });
    if (bidError) throw new Error(bidError.message);

    return new Response(JSON.stringify({ 
      success: true, 
      message: "Bid placed successfully!",
      balance: totalBalance 
    }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
    });
  } catch (error) {
    return new Response(JSON.stringify({ error: error.message }), {
      headers: { ...corsHeaders, "Content-Type": "application/json" },
      status: 500,
    });
  }
});
