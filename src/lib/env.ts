/**
 * Public Supabase settings. Both values are safe to expose to the browser:
 * the publishable (anon) key only grants what Row Level Security allows.
 * NEXT_PUBLIC_* variables must be referenced literally to be inlined.
 */
export function getSupabaseEnv(): { url: string; key: string } {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key =
    process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY ?? process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !key) {
    throw new Error(
      "Missing Supabase settings. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY (see README.md).",
    );
  }
  return { url, key };
}
