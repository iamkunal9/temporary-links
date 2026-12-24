import { beforeEach, expect, test } from "bun:test";
import { handleRequest, USER_HEADER } from "../src/gate";
import { DAY_MS } from "../src/lib/links";
import { createLink } from "../src/lib/store";
import { testDb } from "./d1";

const now = 1_800_000_000_000;
let t: ReturnType<typeof testDb>;
let appSaw: Request[];
beforeEach(() => {
  t = testDb();
  appSaw = [];
});

function send(path: string, { email = null as string | null, at = now, ...init }: RequestInit & { email?: string | null; at?: number } = {}) {
  return handleRequest(new Request(path.startsWith("http:") ? path : `https://to.example.com${path}`, init), {
    db: t.db,
    reportEmail: "report@example.com",
    now: at,
    identify: async () => email,
    app: (request) => (appSaw.push(request), new Response("app")),
  });
}
const add = (slug: string, url: string) => createLink(t.db, url, "me@example.com", now, () => slug);

test("strangers never reach the app or its server functions", async () => {
  for (const method of ["GET", "POST", "PUT", "DELETE"]) {
    for (const path of ["/app", "/app/", "/app?x=1", "/app/_fn/abc", "/x/../app/_fn/abc"]) {
      expect((await send(path, { method, headers: { [USER_HEADER]: "me@example.com" } })).status).toBe(403);
    }
  }
  expect(appSaw).toHaveLength(0);
});

test("nothing outside /app reaches the app, even when signed in", async () => {
  for (const path of ["/", "/_serverFn/abc", "/application", "/App", "//app", "/%61pp", "/abcde"]) {
    await send(path, { email: "me@example.com" });
    expect((await send(path, { method: "POST", email: "me@example.com" })).status).toBe(405);
  }
  expect(appSaw).toHaveLength(0);
});

test("the app gets the verified identity, not the one the client claims", async () => {
  const response = await send("/app/_fn/abc", { method: "POST", body: "hi", email: "me@example.com", headers: { [USER_HEADER]: "boss@example.com" } });
  expect(response.status).toBe(200);
  expect(response.headers.get("Cache-Control")).toBe("private, no-store");
  expect(appSaw[0]!.headers.get(USER_HEADER)).toBe("me@example.com");
  expect(await appSaw[0]!.text()).toBe("hi");
});

test("plain http is upgraded before anything else happens", async () => {
  for (const path of ["/abcde", "/app?x=1"]) {
    const response = await send(`http://to.example.com${path}`, { email: "me@example.com" });
    expect([response.status, response.headers.get("Location")]).toEqual([308, `https://to.example.com${path}`]);
  }
  expect(appSaw).toHaveLength(0);
});

test("the root goes to the app", async () => {
  const response = await send("/");
  expect([response.status, response.headers.get("Location")]).toEqual([302, "/app"]);
});

test("a live link shows the disclaimer and never redirects", async () => {
  await add("abcde", "https://example.com/path");
  const response = await send("/ABCDE");
  const html = await response.text();
  expect(response.status).toBe(200);
  expect(response.headers.get("Location")).toBeNull();
  expect(response.headers.get("Cache-Control")).toBe("no-store");
  expect(response.headers.get("Referrer-Policy")).toBe("no-referrer");
  expect(html).toContain("You’re leaving to.example.com");
  expect(html).toContain("don’t vouch for its content or safety");
  expect(html).toContain('href="https://example.com/path"');
  expect(html).toContain("Expires in 24h");
  expect(html).not.toContain("http-equiv");
});

test("the report email is filled in, with the domain but not the full address", async () => {
  await add("abcde", "https://example.com/private?a=1&b=2");
  const html = await (await send("/abcde")).text();
  const href = /href="(mailto:[^"]+)"/.exec(html)![1]!.replaceAll("&#39;", "'").replaceAll("&amp;", "&");
  const mail = new URL(href);
  expect(mail.pathname).toBe("report@example.com");
  expect([...mail.searchParams.keys()]).toEqual(["subject", "body"]);
  expect(mail.searchParams.get("subject")).toBe("Report link to.example.com/abcde");
  expect(mail.searchParams.get("body")).toBe(
    "I want to report this link: to.example.com/abcde\r\nIt goes to: example.com\r\n\r\nWhat's wrong with it? (phishing, malware, spam, something else)\r\n",
  );
  // Mail apps show "+" literally, so spaces must be %20.
  expect(href).not.toContain("+");
});

test("every https response tells browsers to stay on https", async () => {
  await add("abcde", "https://example.com/");
  for (const path of ["/", "/abcde", "/zzzzz", "/app"]) {
    for (const email of [null, "me@example.com"]) {
      expect((await send(path, { email })).headers.get("Strict-Transport-Security")).toBe("max-age=31536000");
    }
  }
  expect((await send("http://localhost/abcde")).headers.get("Strict-Transport-Security")).toBeNull();
});

test("destinations cannot inject HTML", async () => {
  await add("abcde", `https://example.com/?a="><script>alert(1)</script>&b='x'`);
  const html = await (await send("/abcde")).text();
  expect(html).not.toContain("<script");
  expect(html).toContain("&quot;&gt;&lt;script&gt;");
});

test("lookalike domains are called out", async () => {
  await add("abcde", new URL("https://аpple.com/").href);
  const html = await (await send("/abcde")).text();
  expect(html).toContain("xn--");
  expect(html).toContain("international characters");
});

test("expired is 410 and hides the destination; unknown is 404", async () => {
  await add("abcde", "https://example.com/secret");
  const expired = await send("/abcde", { at: now + DAY_MS });
  expect(expired.status).toBe(410);
  expect(await expired.text()).not.toContain("example.com/secret");
  expect((await send("/zzzzz")).status).toBe(404);
  expect((await send("/nope/nope")).status).toBe(404);
});

test("a mistyped lookalike gets a useful hint", async () => {
  const typo = await send("/k3f0x");
  expect(typo.status).toBe(404);
  expect(await typo.text()).toContain("never use");
  expect(await (await send("/zzzzz")).text()).not.toContain("never use");
});
