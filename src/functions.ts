import { env } from "cloudflare:workers";
import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { USER_HEADER } from "./gate";
import { EXTEND_DAYS, parseDestination, slugFromPath, type ExtendDays } from "./lib/links";
import { createLink, deleteLink, extendLink, listLinks } from "./lib/store";

function signedInEmail(): string {
  const email = getRequest().headers.get(USER_HEADER);
  if (!email) throw new Error("Not signed in");
  return email;
}

function slugFrom(value: unknown): string {
  const slug = typeof value === "string" ? slugFromPath(`/${value}`) : null;
  if (!slug) throw new Error("Invalid slug");
  return slug;
}

export const getLinks = createServerFn().handler(async () => {
  signedInEmail();
  const now = Date.now();
  return {
    now,
    host: new URL(getRequest().url).host,
    links: await listLinks(env.DB, now),
  };
});

export const addLink = createServerFn({ method: "POST" })
  .validator((data: { url: string }) => {
    if (typeof data?.url !== "string") throw new Error("Invalid link");
    return { url: data.url };
  })
  .handler(async ({ data }) => {
    const email = signedInEmail();
    const parsed = parseDestination(data.url, [new URL(getRequest().url).hostname]);
    if (!parsed.ok) return { error: parsed.error };
    return { link: await createLink(env.DB, parsed.url, email, Date.now()) };
  });

export const keepLink = createServerFn({ method: "POST" })
  .validator((data: { slug: string; days: ExtendDays }) => {
    if (!EXTEND_DAYS.includes(data?.days)) throw new Error("Invalid number of days");
    return { slug: slugFrom(data.slug), days: data.days };
  })
  .handler(async ({ data }) => {
    signedInEmail();
    return { link: await extendLink(env.DB, data.slug, data.days, Date.now()) };
  });

export const removeLink = createServerFn({ method: "POST" })
  .validator((data: { slug: string }) => ({ slug: slugFrom(data?.slug) }))
  .handler(async ({ data }) => {
    signedInEmail();
    await deleteLink(env.DB, data.slug);
  });
