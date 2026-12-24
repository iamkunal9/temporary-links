import { expect, test } from "bun:test";
import { hasUnusedCharacters, newSlug, parseDestination, slugFromPath, timeLeft } from "../src/lib/links";

const own = ["to.example.com"];
const parse = (text: string) => parseDestination(text, own);

test("accepts web addresses, with or without a scheme", () => {
  expect(parse(" https://example.com/a?b=1#c ")).toEqual({ ok: true, url: "https://example.com/a?b=1#c" });
  expect(parse("http://example.com")).toEqual({ ok: true, url: "http://example.com/" });
  expect(parse("example.com/page")).toEqual({ ok: true, url: "https://example.com/page" });
  expect(parse("example.com:8443/x")).toEqual({ ok: true, url: "https://example.com:8443/x" });
});

test.each([
  "", "   ", "hello", "hello world", "javascript:alert(1)", "javascript://example.com/%0aalert(1)",
  "data:text/html,<b>x</b>", "ftp://example.com", "mailto:a@example.com", "file:///etc/passwd",
  "http://localhost:3000", "https://user:pw@example.com", "paypal.com@evil.com",
])("rejects %p", (text) => {
  expect(parse(text).ok).toBe(false);
});

test("rejects links to ourselves however they are written", () => {
  for (const text of ["https://to.example.com/abcde", "TO.example.com/abcde", "https://to.example.com./x", "http://to.example.com:8080"]) {
    expect(parse(text).ok).toBe(false);
  }
});

test("allows exactly 2,048 characters", () => {
  const base = "https://example.com/";
  expect(parse(base + "a".repeat(2048 - base.length)).ok).toBe(true);
  expect(parse(base + "a".repeat(2049 - base.length)).ok).toBe(false);
});

test("slugs are five unambiguous characters", () => {
  for (let i = 0; i < 2000; i++) expect(newSlug()).toMatch(/^[2-9cdfghjkmnpqrtvwxy]{5}$/);
});

test("links made with the older, larger alphabet still open", () => {
  expect(slugFromPath("/abesz")).toBe("abesz");
});

test("spots codes with characters no link has ever used", () => {
  for (const path of ["/k3f0x", "/k3fox", "/K3FOX/", "/k3f1x", "/k3fix", "/k3flx"]) {
    expect(hasUnusedCharacters(path)).toBe(true);
  }
  for (const path of ["/k3f9x", "/abesz", "/k3f0", "/login/x", "/"]) {
    expect(hasUnusedCharacters(path)).toBe(false);
  }
});

test("reads slugs from paths", () => {
  expect(slugFromPath("/k3f9x")).toBe("k3f9x");
  expect(slugFromPath("/K3F9X/")).toBe("k3f9x");
  for (const path of ["/app", "/k3f9", "/k3f9xx", "/k3f9x/y", "/k3f0x", "//k3f9x"]) {
    expect(slugFromPath(path)).toBeNull();
  }
});

test("formats time left", () => {
  const m = 60_000;
  expect(timeLeft(24 * 60 * m)).toBe("24h");
  expect(timeLeft(24 * 60 * m - 900)).toBe("24h");
  expect(timeLeft(72 * 60 * m - 900)).toBe("3d");
  expect(timeLeft(25 * 60 * m)).toBe("1d 1h");
  expect(timeLeft((13 * 60 + 12) * m)).toBe("13h 12m");
  expect(timeLeft(5 * m)).toBe("5m");
  expect(timeLeft(1000)).toBe("1m");
});
