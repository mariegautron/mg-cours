import { NextResponse, type NextRequest } from "next/server";

import { createServerClient } from "@supabase/ssr";

import { clientEnv, isSupabaseConfigured } from "@/lib/env";

// `/q` : passation d'un QCM par lien personnel (étudiant·es sans compte). Rien d'autre n'est public.
// `/resultats` : résultats d'une personne par lien personnel (US-147), lus par le haché du jeton.
// `/module` : frise du module par lien partageable (US-130), lue par le haché du jeton.
const PUBLIC_PATHS = ["/login", "/auth", "/q", "/resultats", "/module", "/espace", "/retour"];

/**
 * Refreshes the Supabase session on every request and guards the app.
 * `middleware` was renamed to `proxy` in Next.js 16 (nodejs runtime only).
 */
export async function proxy(request: NextRequest) {
  let response = NextResponse.next({ request });

  // Passation d'un QCM : aucune session, aucun appel d'authentification (l'accès se fait par le jeton).
  if (
    request.nextUrl.pathname.startsWith("/q/") ||
    request.nextUrl.pathname.startsWith("/resultats/") ||
    request.nextUrl.pathname.startsWith("/module/") ||
    request.nextUrl.pathname.startsWith("/espace/") ||
    request.nextUrl.pathname.startsWith("/retour/")
  ) {
    return response;
  }

  // Config manquante : toléré en développement (premier lancement avant `.env.local`). En
  // production, rien ne s'ouvre sans vérifier la connexion.
  if (!isSupabaseConfigured) {
    if (process.env.NODE_ENV !== "production") return response;
    console.error("Configuration Supabase manquante");
    return new NextResponse("Service indisponible : configuration manquante.", {
      status: 500,
      headers: { "Content-Type": "text/plain; charset=utf-8" },
    });
  }

  const supabase = createServerClient(
    clientEnv.NEXT_PUBLIC_SUPABASE_URL,
    clientEnv.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    {
      cookies: {
        getAll() {
          return request.cookies.getAll();
        },
        setAll(cookiesToSet) {
          cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value));
          response = NextResponse.next({ request });
          cookiesToSet.forEach(({ name, value, options }) =>
            response.cookies.set(name, value, options),
          );
        },
      },
    },
  );

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const { pathname } = request.nextUrl;
  const isPublic = PUBLIC_PATHS.some((p) => pathname === p || pathname.startsWith(`${p}/`));

  if (!user && !isPublic) {
    const url = request.nextUrl.clone();
    url.pathname = "/login";
    url.searchParams.set("next", pathname);
    return NextResponse.redirect(url);
  }

  if (user && pathname === "/login") {
    const url = request.nextUrl.clone();
    url.pathname = "/dashboard";
    return NextResponse.redirect(url);
  }

  return response;
}

export const config = {
  matcher: ["/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)"],
};
