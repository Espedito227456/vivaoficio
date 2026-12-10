"use client";

import { createBrowserClient } from "@supabase/ssr";
import { getSupabaseConfig } from "@/lib/supabase/env";

let cachedClient: ReturnType<typeof createBrowserClient> | null = null;

export function useSupabase() {
  if (!cachedClient) {
    const { url, anonKey } = getSupabaseConfig();
    cachedClient = createBrowserClient(url, anonKey);
  }
  return cachedClient;
}