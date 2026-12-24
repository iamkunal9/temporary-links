import { beforeEach, expect, test } from "bun:test";
import { DAY_MS } from "../src/lib/links";
import { cleanUp, createLink, deleteLink, extendLink, getLink, listLinks } from "../src/lib/store";
import { testDb } from "./d1";

const now = 1_800_000_000_000;
let t: ReturnType<typeof testDb>;
beforeEach(() => void (t = testDb()));
const make = (slug: string, at = now) =>
  createLink(t.db, `https://example.com/${slug}`, "me@example.com", at, () => slug);

test("a new link lasts exactly 24 hours", async () => {
  expect(await make("aaaaa")).toEqual({ slug: "aaaaa", destination: "https://example.com/aaaaa", expiresAt: now + DAY_MS });
  expect((await getLink(t.db, "aaaaa", now + DAY_MS - 1)).state).toBe("live");
  expect((await getLink(t.db, "aaaaa", now + DAY_MS)).state).toBe("expired");
});

test("a taken slug is retried and never overwritten", async () => {
  await make("aaaaa");
  const slugs = ["aaaaa", "bbbbb"];
  const link = await createLink(t.db, "https://other.com/", "me@example.com", now, () => slugs.shift()!);
  expect(link.slug).toBe("bbbbb");
  expect(await getLink(t.db, "aaaaa", now)).toMatchObject({ link: { destination: "https://example.com/aaaaa" } });
});

test("quick extensions both count and stop at 30 days left", async () => {
  await make("aaaaa");
  await Promise.all([extendLink(t.db, "aaaaa", 1, now), extendLink(t.db, "aaaaa", 2, now)]);
  expect(await getLink(t.db, "aaaaa", now)).toMatchObject({ link: { expiresAt: now + 4 * DAY_MS } });
  for (let i = 0; i < 6; i++) await extendLink(t.db, "aaaaa", 7, now);
  expect(await getLink(t.db, "aaaaa", now)).toMatchObject({ link: { expiresAt: now + 30 * DAY_MS } });
  // It can be topped up again later.
  expect((await extendLink(t.db, "aaaaa", 1, now + 2 * DAY_MS))?.expiresAt).toBe(now + 31 * DAY_MS);
});

test("expired and unknown links cannot be extended", async () => {
  await make("aaaaa");
  expect(await extendLink(t.db, "aaaaa", 7, now + DAY_MS)).toBeNull();
  expect(await extendLink(t.db, "zzzzz", 7, now)).toBeNull();
});

test("lists live links, soonest expiry first", async () => {
  await make("ccccc", now - DAY_MS);
  await make("bbbbb", now);
  await make("aaaaa", now - 1000);
  expect((await listLinks(t.db, now)).map((l) => l.slug)).toEqual(["aaaaa", "bbbbb"]);
});

test("deleting is immediate, erases the details and retires the code", async () => {
  await make("aaaaa");
  await deleteLink(t.db, "aaaaa");
  expect((await getLink(t.db, "aaaaa", now)).state).toBe("missing");
  expect(await extendLink(t.db, "aaaaa", 7, now)).toBeNull();
  expect(t.sqlite.query("SELECT * FROM links").all()).toEqual([
    { slug: "aaaaa", destination: null, created_by: "", created_at: 0, expires_at: 0 },
  ]);
  await cleanUp(t.db, now + 365 * DAY_MS);
  expect((await getLink(t.db, "aaaaa", now + 365 * DAY_MS)).state).toBe("missing");
  await expect(make("aaaaa", now + 365 * DAY_MS)).rejects.toThrow("free slug");
});

test("cleanup erases expired details but never frees the code", async () => {
  await make("aaaaa");
  await make("bbbbb", now + 5 * DAY_MS);
  await cleanUp(t.db, now + DAY_MS);
  expect(t.sqlite.query("SELECT slug, destination, created_by FROM links ORDER BY slug").all()).toEqual([
    { slug: "aaaaa", destination: null, created_by: "" },
    { slug: "bbbbb", destination: "https://example.com/bbbbb", created_by: "me@example.com" },
  ]);
  const later = now + 365 * DAY_MS;
  await cleanUp(t.db, later);
  expect((await getLink(t.db, "aaaaa", later)).state).toBe("expired");
  await expect(make("aaaaa", later)).rejects.toThrow("free slug");
});
