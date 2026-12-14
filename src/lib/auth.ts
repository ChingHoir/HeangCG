import "server-only";
import { cache } from "react";
import { redirect } from "next/navigation";
import { connection } from "next/server";
import type { UserRole } from "@/lib/database.types";
import { createClient } from "@/lib/supabase/server";

export interface CurrentUser {
  id: string;
  email: string | null;
  fullName: string;
  role: UserRole;
  isStaff: boolean;
}

/** The signed-in user (verified JWT + profile), or null. Cached per request. */
export const getCurrentUser = cache(async (): Promise<CurrentUser | null> => {
  // Supabase validates JWT expiry against the current time. Declare that this
  // session lookup belongs to the incoming request so Cache Components never
  // attempts to prerender it (every protected page shares this helper).
  await connection();
  const supabase = await createClient();
  const { data, error } = await supabase.auth.getClaims();
  if (error || !data?.claims?.sub) return null;
  const { claims } = data;

  const { data: profile } = await supabase
    .from("profiles")
    .select("full_name, role")
    .eq("id", claims.sub)
    .maybeSingle();

  const role: UserRole = profile?.role ?? "student";
  return {
    id: claims.sub,
    email: typeof claims.email === "string" ? claims.email : null,
    fullName: profile?.full_name ?? "",
    role,
    isStaff: role === "admin",
  };
});

/** Use in pages and actions that need a signed-in user. */
export async function requireUser(next?: string): Promise<CurrentUser> {
  const user = await getCurrentUser();
  if (!user) redirect(next ? `/login?next=${encodeURIComponent(next)}` : "/login");
  return user;
}

/**
 * Use in every admin page and Server Action. The database enforces the same
 * rule through RLS; this check gives a clear error and avoids leaking UI.
 */
export async function requireStaff(): Promise<CurrentUser> {
  const user = await requireUser("/admin");
  if (!user.isStaff) redirect("/dashboard?error=forbidden");
  return user;
}
