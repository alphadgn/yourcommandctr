// Server-only helpers for server functions. Clients are built per request so the
// caller's identity is always the current request's.
import { createClient } from "@supabase/supabase-js";
import { getRequestHeader } from "@tanstack/react-start/server";

const env = (name: string) => process.env[name] ?? "";

const options = { auth: { persistSession: false, autoRefreshToken: false } };

/** Full-access client: never return its results to the browser unfiltered. */
export const adminClient = () => createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"), options);

const publicClient = () =>
  createClient(env("SUPABASE_URL"), env("SUPABASE_PUBLISHABLE_KEY") || env("SUPABASE_ANON_KEY"), options);

/** The signed-in member behind this request, checked with the auth server, or null. */
export async function requestUser() {
  const header = getRequestHeader("Authorization") ?? "";
  if (!header.startsWith("Bearer ")) return null;
  const { data, error } = await publicClient().auth.getUser(header.slice("Bearer ".length).trim());
  return error ? null : data.user;
}

export const requestOrigin = () => getRequestHeader("origin") ?? null;

export const secret = (name: string) => process.env[name];
