import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { z } from 'npm:zod@3';
import { founderIdFrom, handlePhoneAccess, type PhoneRequest } from './access.ts';

const bodySchema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('status') }).strict(),
  z.object({ action: z.literal('masked'), userId: z.string().uuid() }).strict(),
  // Any reason string is accepted here so that a bad one is refused and logged by the database.
  z.object({ action: z.literal('reveal'), userId: z.string().uuid(), reason: z.string().optional(), stepUpFailed: z.boolean().optional() }).strict(),
]);

const json = (data: unknown, status = 200) =>
  new Response(JSON.stringify(data), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
  });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);
  const authorization = req.headers.get('Authorization');
  if (!authorization?.startsWith('Bearer ')) return json({ error: 'Authentication required' }, 401);

  let body: PhoneRequest;
  try {
    body = bodySchema.parse(await req.json()) as PhoneRequest;
  } catch {
    return json({ error: 'Invalid request' }, 400);
  }

  try {
    const db = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
      auth: { persistSession: false },
    });
    const result = await handlePhoneAccess(authorization.slice(7), body, {
      founderId: founderIdFrom(Deno.env.get('FOUNDER_USER_ID')),
      async getUserId(token) {
        // The auth server checks the signature and that the session still exists.
        const { data, error } = await db.auth.getUser(token);
        if (error || !data.user) return null;
        const bannedUntil = (data.user as { banned_until?: string }).banned_until;
        return bannedUntil && Date.parse(bannedUntil) > Date.now() ? null : data.user.id;
      },
      async isAdmin(userId) {
        const { data, error } = await db.from('user_roles').select('role').eq('user_id', userId).eq('role', 'admin');
        if (error) throw new Error('Role lookup failed');
        return (data ?? []).length > 0;
      },
      async lookup(args) {
        const { data, error } = await db.rpc('member_phone_access', args).single();
        if (error || !data) throw new Error('Phone access failed');
        const row = data as { result_outcome: string; result_value: string | null };
        return { outcome: row.result_outcome, value: row.result_value };
      },
    });
    return json(result.body, result.status);
  } catch {
    // Never log the error: keep numbers and tokens out of server logs.
    console.error('member-phone unavailable');
    return json({ error: 'Phone access is unavailable. Nothing was shown.' }, 503);
  }
});
