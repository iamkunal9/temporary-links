import { useEffect, useRef, useState, type CSSProperties } from "react";
import { keepLink, removeLink } from "./functions";
import { DAY_MS, EXTEND_DAYS, MAX_LEFT_MS, timeLeft, type ExtendDays } from "./lib/links";
import type { Link } from "./lib/store";

interface Props {
  link: Link;
  host: string;
  now: number;
  fresh?: boolean;
  refresh: () => Promise<void>;
  onRemoved: () => void;
}

export function Ticket({ link, host, now, fresh = false, refresh, onRemoved }: Props) {
  const copyButton = useRef<HTMLButtonElement>(null);
  const address = useRef<HTMLAnchorElement>(null);
  const [copied, setCopied] = useState(false);
  const [confirming, setConfirming] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [mounted, setMounted] = useState(false);

  const left = link.expiresAt - now;
  const full = left > MAX_LEFT_MS - 60_000;
  // The ink fades over the last 24 hours, like thermal paper.
  const ink = Math.round(Math.min(1, Math.max(0, left / DAY_MS)) * 100);

  useEffect(() => setMounted(true), []);
  useEffect(() => {
    if (fresh) copyButton.current?.focus();
  }, [fresh]);
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(false), 2000);
    return () => clearTimeout(timer);
  }, [copied]);

  async function copy() {
    setMessage("");
    try {
      await navigator.clipboard.writeText(`${location.origin}/${link.slug}`);
      setCopied(true);
    } catch {
      if (address.current) getSelection()?.selectAllChildren(address.current);
      setMessage("Your browser blocked copying. The link is selected, so copy it from there.");
    }
  }

  async function run(action: () => Promise<string>) {
    setBusy(true);
    setMessage("");
    try {
      const result = await action();
      await refresh();
      setMessage(result);
    } catch {
      setMessage("That didn’t go through. Your sign-in may have expired, so reload the page.");
    } finally {
      setBusy(false);
      setConfirming(false);
    }
  }

  const keep = (days: ExtendDays) =>
    run(async () => {
      const { link: updated } = await keepLink({ data: { slug: link.slug, days } });
      if (!updated) return "This link already expired or was deleted.";
      return updated.expiresAt - now > MAX_LEFT_MS - 60_000 ? "Topped up to 30 days, the maximum." : "";
    });

  const remove = () =>
    run(async () => {
      await removeLink({ data: { slug: link.slug } });
      onRemoved();
      return "";
    });

  return (
    <article className="ticket" style={{ "--ink-left": `${ink}%` } as CSSProperties}>
      <div className="ticket-top">
        <a className="address" ref={address} href={`/${link.slug}`} target="_blank" rel="noreferrer">
          {host}/<strong>{link.slug}</strong>
        </a>
        <button ref={copyButton} className="button" onClick={copy} aria-label={`Copy ${host}/${link.slug}`}>
          {copied ? "Copied" : "Copy"}
        </button>
      </div>
      <p className="destination" title={link.destination}>{link.destination}</p>
      <div className="expiry">
        <p>
          <strong>{timeLeft(left)} left</strong>
          {mounted && (
            <time dateTime={new Date(link.expiresAt).toISOString()}>
              {" · until "}
              {new Date(link.expiresAt).toLocaleString(undefined, {
                weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit",
              })}
            </time>
          )}
        </p>
        {confirming ? (
          <span className="confirm">
            Stop this link now?
            <button className="text-button" onClick={remove} disabled={busy} autoFocus>Delete</button>
            <button className="text-button" onClick={() => setConfirming(false)} disabled={busy}>Keep</button>
          </span>
        ) : (
          <button className="text-button" onClick={() => setConfirming(true)} aria-label={`Delete ${link.slug}`}>
            Delete
          </button>
        )}
      </div>
      <p className="ticket-message" role="status">{copied ? <span className="sr-only">Copied</span> : message}</p>
      <div className="stubs" role="group" aria-label={`Keep ${link.slug} active longer`}>
        {EXTEND_DAYS.map((days) => (
          <button key={days} onClick={() => keep(days)} disabled={busy || full}>
            +{days} {days === 1 ? "day" : "days"}
          </button>
        ))}
      </div>
    </article>
  );
}
