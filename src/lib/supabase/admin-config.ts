import "server-only";
import { Buffer } from "node:buffer";

function isServiceRoleKey(key: string) {
  if (key.startsWith("sb_secret_")) return true;

  const parts = key.split(".");
  if (parts.length !== 3) return false;

  try {
    const claims: unknown = JSON.parse(Buffer.from(parts[1], "base64url").toString("utf8"));
    return typeof claims === "object"
      && claims !== null
      && "role" in claims
      && claims.role === "service_role";
  } catch {
    return false;
  }
}

export function getSupabaseAdminConfig() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url) {
    throw new Error("Configure NEXT_PUBLIC_SUPABASE_URL in the server environment.");
  }
  if (!serviceRoleKey) {
    throw new Error("Configure SUPABASE_SERVICE_ROLE_KEY in the server environment.");
  }
  if (serviceRoleKey.startsWith("NEXT_PUBLIC_")) {
    throw new Error("The Supabase service role key is not allowed in public variables.");
  }
  if (serviceRoleKey === anonKey || serviceRoleKey.startsWith("sb_publishable_") || !isServiceRoleKey(serviceRoleKey)) {
    throw new Error("SUPABASE_SERVICE_ROLE_KEY must be a server-only service role key.");
  }

  return { url, serviceRoleKey };
}
