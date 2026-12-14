import { createServerClient } from "@supabase/ssr";
import { NextResponse, type NextRequest } from "next/server";
import type { Database } from "@/lib/database.types";
import { getSupabaseEnv } from "@/lib/env";

const PROTECTED_PREFIXES = ["/dashboard", "/lessons", "/quiz", "/history", "/leaderboard", "/admin", "/account"];
const AUTH_PAGES = ["/login", "/signup", "/admin/login"];

/**
 * Refresh the Supabase session cookie on every request and send signed-out
 * visitors of protected pages to the login page. This is only an optimistic
 * check; pages and the database (RLS) enforce access themselves.
 */
export async function updateSession(request: NextRequest) {
  let response = NextResponse.next({ request });
  const { url, key } = getSupabaseEnv();

  const supabase = createServerClient<Database>(url, key, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet, headers) {
        for (const { name, value } of cookiesToSet) request.cookies.set(name, value);
        response = NextResponse.next({ request });
        for (const { name, value, options } of cookiesToSet) response.cookies.set(name, value, options);
        for (const [h, v] of Object.entries(headers ?? {})) response.headers.set(h, v);
      },
    },
  });

  // Validates the JWT and refreshes it when needed. Do not remove.
  const { data } = await supabase.auth.getClaims();
  const signedIn = Boolean(data?.claims);
  const path = request.nextUrl.pathname;

  const redirectTo = (pathname: string, params?: Record<string, string>) => {
    const target = request.nextUrl.clone();
    target.pathname = pathname;
    target.search = "";
    for (const [k, v] of Object.entries(params ?? {})) target.searchParams.set(k, v);
    const redirect = NextResponse.redirect(target);
    // keep any refreshed auth cookies
    for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie);
    return redirect;
  };

  if (!signedIn && !AUTH_PAGES.includes(path) && PROTECTED_PREFIXES.some((p) => path === p || path.startsWith(`${p}/`))) {
    return redirectTo(path === "/admin" || path.startsWith("/admin/") ? "/admin/login" : "/login", {
      next: path + request.nextUrl.search,
    });
  }
  if (signedIn && (path === "/" || AUTH_PAGES.includes(path))) {
    return redirectTo("/dashboard");
  }
  return response;
}
