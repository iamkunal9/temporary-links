import type { D1Database } from "@cloudflare/workers-types";
import { hasUnusedCharacters, slugFromPath } from "./lib/links";
import { expiredPage, leavingPage, missingPage, refusedPage } from "./lib/pages";
import { getLink } from "./lib/store";

/** Set only here, after verification. Anything the client sent is overwritten. */
export const USER_HEADER = "x-verified-email";

export interface GateDeps {
  db: D1Database;
  reportEmail: string;
  now: number;
  identify: (request: Request) => Promise<string | null>;
  app: (request: Request) => Response | Promise<Response>;
}

/**
 * Every request passes through here. The app, including its server functions,
 * is only reachable at /app and only with a verified identity.
 */
export async function handleRequest(request: Request, deps: GateDeps): Promise<Response> {
  const response = await route(request, deps);
  if (new URL(request.url).protocol === "https:") {
    response.headers.set("Strict-Transport-Security", "max-age=31536000");
  }
  return response;
}

async function route(request: Request, deps: GateDeps): Promise<Response> {
  const url = new URL(request.url);
  const { pathname, host } = url;

  if (url.protocol === "http:" && url.hostname !== "localhost") {
    url.protocol = "https:";
    return new Response(null, { status: 308, headers: { Location: url.href } });
  }

  if (pathname === "/app" || pathname.startsWith("/app/")) {
    const email = await deps.identify(request);
    if (!email) return refusedPage();
    const headers = new Headers(request.headers);
    headers.set(USER_HEADER, email);
    return lockDown(await deps.app(new Request(request, { headers })));
  }

  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("Method not allowed", { status: 405, headers: { Allow: "GET, HEAD" } });
  }
  if (pathname === "/") {
    return new Response(null, { status: 302, headers: { Location: "/app" } });
  }

  const slug = slugFromPath(pathname);
  if (!slug) return missingPage({ typo: hasUnusedCharacters(pathname) });
  const found = await getLink(deps.db, slug, deps.now);
  if (found.state === "missing") return missingPage();
  if (found.state === "expired") return expiredPage();
  return leavingPage(found.link, { host, now: deps.now, reportEmail: deps.reportEmail });
}

function lockDown(response: Response): Response {
  const locked = new Response(response.body, response);
  locked.headers.set("Cache-Control", "private, no-store");
  locked.headers.set("Content-Security-Policy", "frame-ancestors 'none'");
  locked.headers.set("Referrer-Policy", "same-origin");
  locked.headers.set("X-Content-Type-Options", "nosniff");
  locked.headers.set("X-Robots-Tag", "noindex, nofollow");
  return locked;
}
