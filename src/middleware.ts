import { NextResponse, type NextRequest } from "next/server";

const PUBLIC = ["/connexion", "/invitation", "/mot-de-passe-oublie", "/reinitialiser", "/api/health"];

/** Filtre rapide : sans cookie de session, redirection vers la connexion. La vérification réelle est faite côté serveur. */
export function middleware(req: NextRequest) {
  const { pathname, search } = req.nextUrl;
  if (PUBLIC.some((p) => pathname.startsWith(p))) return NextResponse.next();
  if (!req.cookies.get("mci_session")) {
    const url = req.nextUrl.clone();
    url.pathname = "/connexion";
    url.search = pathname !== "/" ? `?suite=${encodeURIComponent(pathname + search)}` : "";
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}
export const config = { matcher: ["/((?!_next/|favicon.ico|.*\\.(?:woff2?|png|svg|ico)$).*)"] };
