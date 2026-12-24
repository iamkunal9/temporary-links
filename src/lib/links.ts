const HOUR = 60 * 60 * 1000;
export const DAY_MS = 24 * HOUR;
export const DEFAULT_LIFE_MS = DAY_MS;
export const MAX_LEFT_MS = 30 * DAY_MS;
export const EXTEND_DAYS = [1, 2, 7] as const;
export type ExtendDays = (typeof EXTEND_DAYS)[number];

const MAX_URL_LENGTH = 2048;

// Slugs get retyped from slides, calls and chat apps whose font we don't control.
// Left out as lookalikes: 0/o, 1/i/l, s (5), z (2), b (8), u (v).
// Left out with u, so slugs rarely spell a word: a, e.
const ALPHABET = "23456789cdfghjkmnpqrtvwxy";
const SLUG_LENGTH = 5;
// Wider than ALPHABET: early links also used a, b, e, s, u and z.
const SLUG_PATH = /^\/([2-9a-hjkmnp-z]{5})\/?$/i;
const UNUSED_CHARACTERS = /^\/(?=[a-z0-9]{5}\/?$).*[01ilo]/i;

export function newSlug(): string {
  // Discard bytes past the last full multiple so every character is equally likely.
  const limit = 256 - (256 % ALPHABET.length);
  let slug = "";
  while (slug.length < SLUG_LENGTH) {
    for (const byte of crypto.getRandomValues(new Uint8Array(SLUG_LENGTH))) {
      if (byte < limit && slug.length < SLUG_LENGTH) {
        slug += ALPHABET[byte % ALPHABET.length];
      }
    }
  }
  return slug;
}

export function slugFromPath(pathname: string): string | null {
  return SLUG_PATH.exec(pathname)?.[1]?.toLowerCase() ?? null;
}

/** True for a slug-shaped path that must be a typo, because no slug has 0, 1, i, l or o. */
export function hasUnusedCharacters(pathname: string): boolean {
  return UNUSED_CHARACTERS.test(pathname);
}

export type ParsedDestination =
  | { ok: true; url: string }
  | { ok: false; error: string };

const bareHost = (host: string) => host.toLowerCase().replace(/\.+$/, "");

export function parseDestination(
  input: string,
  ownHosts: string[],
): ParsedDestination {
  const fail = (error: string): ParsedDestination => ({ ok: false, error });

  let text = input.trim();
  if (!text) return fail("Paste a link first.");
  // "example.com/page" is what people copy from an address bar.
  if (/^[^\s/:]+\.[^\s/:]+(:\d+)?([/?#]|$)/.test(text)) text = `https://${text}`;

  let url: URL;
  try {
    url = new URL(text);
  } catch {
    return fail("That doesn't look like a web address.");
  }
  if (url.protocol !== "https:" && url.protocol !== "http:") {
    return fail("Only http and https links work here.");
  }
  if (url.username || url.password) {
    return fail("That link has a username or password in it. Remove it first.");
  }
  const host = bareHost(url.hostname);
  if (!host.includes(".")) return fail("That doesn't look like a web address.");
  if (ownHosts.some((own) => bareHost(own) === host)) {
    return fail("That's already one of our short links.");
  }
  if (url.href.length > MAX_URL_LENGTH) {
    return fail(`That link is too long. The limit is ${MAX_URL_LENGTH} characters.`);
  }
  return { ok: true, url: url.href };
}

/** Rounds up to the minute, so a link made just now reads "24h" and not "23h 59m". */
export function timeLeft(ms: number): string {
  const minutes = Math.max(1, Math.ceil(ms / 60_000));
  if (minutes === 1440) return "24h";
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  if (days > 0) return hours ? `${days}d ${hours}h` : `${days}d`;
  if (hours > 0) return minutes % 60 ? `${hours}h ${minutes % 60}m` : `${hours}h`;
  return `${minutes}m`;
}
