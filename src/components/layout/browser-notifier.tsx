"use client";

import { useEffect } from "react";

/**
 * When enabled and permission is granted, polls for new unread notifications and shows them
 * as native browser notifications. Shown ids are remembered per browser to avoid repeats.
 */
export function BrowserNotifier({ enabled }: { enabled: boolean }) {
  useEffect(() => {
    if (!enabled || typeof window === "undefined" || !("Notification" in window)) return;
    if (Notification.permission !== "granted") return;
    let cancelled = false;
    const seenKey = "kt-notified";
    const readSeen = (): string[] => {
      try {
        return JSON.parse(localStorage.getItem(seenKey) ?? "[]");
      } catch {
        return [];
      }
    };
    const poll = async () => {
      try {
        const res = await fetch("/api/notifications/unread", { cache: "no-store" });
        if (!res.ok || cancelled) return;
        const items: { id: string; title: string; body: string; href?: string | null }[] = await res.json();
        const seen = new Set(readSeen());
        for (const n of items) {
          if (seen.has(n.id)) continue;
          const notification = new Notification(n.title, { body: n.body, tag: n.id });
          notification.onclick = () => {
            window.focus();
            if (n.href) window.location.href = n.href;
          };
          seen.add(n.id);
        }
        try {
          localStorage.setItem(seenKey, JSON.stringify([...seen].slice(-200)));
        } catch {}
      } catch {}
    };
    void poll();
    const id = setInterval(poll, 5 * 60_000);
    return () => {
      cancelled = true;
      clearInterval(id);
    };
  }, [enabled]);
  return null;
}
