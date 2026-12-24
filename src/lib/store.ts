import type { D1Database } from "@cloudflare/workers-types";
import { DAY_MS, DEFAULT_LIFE_MS, MAX_LEFT_MS, newSlug } from "./links";

export interface Link {
  slug: string;
  destination: string;
  expiresAt: number;
}

export type Lookup =
  | { state: "live"; link: Link }
  | { state: "expired" }
  | { state: "missing" };

const FIELDS = "slug, destination, expires_at AS expiresAt";

// Rows are never removed, so a slug is never reused and an old link can't start
// opening something new. A deleted link keeps only its slug and this marker.
const DELETED = 0;

export async function createLink(
  db: D1Database,
  destination: string,
  createdBy: string,
  now: number,
  makeSlug: () => string = newSlug,
): Promise<Link> {
  for (let attempt = 0; attempt < 5; attempt++) {
    const link = await db
      .prepare(
        `INSERT INTO links (slug, destination, created_by, created_at, expires_at)
         VALUES (?, ?, ?, ?, ?) ON CONFLICT DO NOTHING RETURNING ${FIELDS}`,
      )
      .bind(makeSlug(), destination, createdBy, now, now + DEFAULT_LIFE_MS)
      .first<Link>();
    if (link) return link;
  }
  throw new Error("Could not find a free slug");
}

export async function getLink(
  db: D1Database,
  slug: string,
  now: number,
): Promise<Lookup> {
  const link = await db
    .prepare(`SELECT ${FIELDS} FROM links WHERE slug = ?`)
    .bind(slug)
    .first<Link>();
  if (!link || link.expiresAt === DELETED) return { state: "missing" };
  return link.expiresAt > now ? { state: "live", link } : { state: "expired" };
}

export async function listLinks(db: D1Database, now: number): Promise<Link[]> {
  const { results } = await db
    .prepare(`SELECT ${FIELDS} FROM links WHERE expires_at > ? ORDER BY expires_at, slug`)
    .bind(now)
    .all<Link>();
  return results;
}

/** Returns null when the link has expired or was deleted. */
export async function extendLink(
  db: D1Database,
  slug: string,
  days: number,
  now: number,
): Promise<Link | null> {
  return db
    .prepare(
      `UPDATE links SET expires_at = MIN(expires_at + ?, ?)
       WHERE slug = ? AND expires_at > ? RETURNING ${FIELDS}`,
    )
    .bind(days * DAY_MS, now + MAX_LEFT_MS, slug, now)
    .first<Link>();
}

export async function deleteLink(db: D1Database, slug: string): Promise<void> {
  await db
    .prepare(
      `UPDATE links SET destination = NULL, created_by = '', created_at = 0, expires_at = ${DELETED}
       WHERE slug = ?`,
    )
    .bind(slug)
    .run();
}

/** Erases where expired links pointed and who made them. */
export async function cleanUp(db: D1Database, now: number): Promise<void> {
  await db
    .prepare(
      `UPDATE links SET destination = NULL, created_by = ''
       WHERE expires_at <= ? AND destination IS NOT NULL`,
    )
    .bind(now)
    .run();
}
