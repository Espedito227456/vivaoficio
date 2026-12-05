import { createServerClient } from "@supabase/ssr";
import { NextResponse } from "next/server";
import type { NextRequest } from "next/server";
import { getSupabaseConfig } from "@/lib/supabase/env";

function isProtectedPath(pathname: string) {
  if (pathname.startsWith("/admin/")) return pathname !== "/admin/entrar";
  if (pathname === "/admin") return true;
  if (pathname.startsWith("/cliente/")) return true;
  if (pathname === "/profissional" || pathname.startsWith("/profissional/")) {
    return pathname !== "/profissional/cadastro" && pathname !== "/profissional/entrar";
  }
  if (pathname === "/redefinir-senha") return true;
  return false;
}

function redirectWithCookies(path: string, request: NextRequest, response: NextResponse) {
  const redirect = NextResponse.redirect(new URL(path, request.url));
  for (const cookie of response.cookies.getAll()) redirect.cookies.set(cookie);
  return redirect;
}

export async function proxy(request: NextRequest) {
  const response = NextResponse.next({ request });
  const { url, anonKey } = getSupabaseConfig();
  const supabase = createServerClient(url, anonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll();
      },
      setAll(cookiesToSet) {
        for (const { name, value, options } of cookiesToSet) {
          request.cookies.set(name, value);
          response.cookies.set(name, value, {
            ...options,
            httpOnly: true,
            secure: process.env.NODE_ENV === "production",
            sameSite: "lax"
          });
        }
      }
    }
  });

  const { data: claimsData, error: claimsError } = await supabase.auth.getClaims();
  if (!isProtectedPath(request.nextUrl.pathname)) return response;

  const userId = claimsData?.claims.sub;
  if (claimsError || typeof userId !== "string") {
    const loginPath = request.nextUrl.pathname.startsWith("/admin")
      ? "/admin/entrar"
      : request.nextUrl.pathname.startsWith("/profissional/")
        ? "/profissional/entrar"
        : "/entrar";
    return redirectWithCookies(loginPath, request, response);
  }

  const { data: profile, error: profileError } = await supabase
    .from("profiles")
    .select("role, status")
    .eq("auth_user_id", userId)
    .maybeSingle();

  if (profileError || !profile || profile.status !== "active") {
    return redirectWithCookies("/auth/error", request, response);
  }

  const pathname = request.nextUrl.pathname;
  const requiredRole = pathname.startsWith("/admin")
    ? "admin"
    : pathname.startsWith("/profissional")
      ? "professional"
      : pathname.startsWith("/cliente") || pathname.startsWith("/pedido")
        ? "customer"
        : null;

  if (requiredRole && profile.role !== requiredRole) {
    const loginPath = requiredRole === "admin"
      ? "/admin/entrar"
      : requiredRole === "professional"
        ? "/profissional/entrar"
        : "/entrar";
    return redirectWithCookies(loginPath, request, response);
  }

  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico).*)"]
};
