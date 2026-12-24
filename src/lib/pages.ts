import { timeLeft } from "./links";
import type { Link } from "./store";

const HEADERS = {
  "Content-Type": "text/html; charset=utf-8",
  "Cache-Control": "no-store",
  "Content-Security-Policy":
    "default-src 'none'; style-src 'self'; font-src 'self'; img-src 'self'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
  "Referrer-Policy": "no-referrer",
  "X-Content-Type-Options": "nosniff",
  "X-Robots-Tag": "noindex, nofollow",
};

const ESCAPES: Record<string, string> = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
};
const esc = (text: string) => text.replace(/[&<>"']/g, (c) => ESCAPES[c]!);

function page(status: number, title: string, body: string): Response {
  return new Response(
    `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex, nofollow">
<meta name="theme-color" content="#0b57a4">
<meta property="og:title" content="A temporary link">
<meta property="og:description" content="Open it to see where it goes.">
<title>${esc(title)}</title>
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/ticket.css">
</head>
<body>
<main class="public">
<article class="ticket notice">
${body}
</article>
</main>
</body>
</html>`,
    { status, headers: HEADERS },
  );
}

/** Names only the destination's domain: a full phishing URL could land the report in spam. */
function reportLink(email: string, shortLink: string, destinationHost: string): string {
  const subject = `Report link ${shortLink}`;
  const body = [
    `I want to report this link: ${shortLink}`,
    `It goes to: ${destinationHost}`,
    "",
    "What's wrong with it? (phishing, malware, spam, something else)",
    "",
  ].join("\r\n");
  const address = encodeURIComponent(email).replace("%40", "@");
  return `mailto:${address}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
}

export function leavingPage(
  link: Link,
  { host, now, reportEmail }: { host: string; now: number; reportEmail: string },
): Response {
  const target = new URL(link.destination);
  const name = esc(target.host);
  const lookalike = target.hostname.split(".").some((part) => part.startsWith("xn--"))
    ? `<p class="warning">This address uses international characters, which can be made to look like another site.</p>`
    : "";
  const report = reportEmail
    ? ` · <a href="${esc(reportLink(reportEmail, `${host}/${link.slug}`, target.host))}">Report this link</a>`
    : "";
  return page(
    200,
    `You're leaving ${host}`,
    `<h1>You’re leaving ${esc(host)}</h1>
<p>This link goes to</p>
<p class="domain">${name}</p>
<p class="full-url">${esc(link.destination)}</p>
${lookalike}
<p>We don’t control this site and don’t vouch for its content or safety. Don’t enter passwords or payment details unless you trust it.</p>
<a class="button" href="${esc(link.destination)}" rel="noopener noreferrer nofollow">Continue to ${name}</a>
<p class="small">Expires in ${timeLeft(link.expiresAt - now)}${report}</p>`,
  );
}

export const expiredPage = () =>
  page(
    410,
    "This link ran out of time",
    `<h1>This link ran out of time</h1>
<p>Links here are temporary, and this one has expired. Ask whoever sent it for a fresh one.</p>`,
  );

export const missingPage = ({ typo = false } = {}) =>
  page(
    404,
    "There's no link here",
    `<h1>There’s no link here</h1>
<p>${
      typo
        ? "The address has a typo. Our links never use the digits 0 and 1 or the letters i, l and o. Check it again, or ask whoever sent it."
        : "It may have been deleted, or the address has a typo. Check it, or ask whoever sent it."
    }</p>`,
  );

export const refusedPage = () =>
  page(
    403,
    "Sign in needed",
    `<h1>This part is private</h1>
<p>Only people on the allowed list can make links. If that’s you, sign in through Cloudflare and try again.</p>`,
  );
