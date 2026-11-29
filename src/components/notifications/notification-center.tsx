"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { formatDistanceToNow } from "date-fns";
import { Bell, BellOff, BookMarked, CheckCheck, ClipboardList, Flame, GraduationCap, Mail, MailOpen, Megaphone, Trash2, type LucideIcon } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/misc";
import { ConfirmDialog } from "@/components/ui/dialog";
import { Tooltip } from "@/components/ui/primitives";
import { useAction } from "@/hooks/use-action";
import { cn } from "@/lib/utils";
import {
  clearReadNotificationsAction,
  deleteNotificationAction,
  markAllNotificationsReadAction,
  markNotificationReadAction,
  markNotificationUnreadAction,
} from "@/features/notifications/actions";

export interface NotificationView {
  id: string;
  type: string;
  title: string;
  body: string;
  href: string | null;
  readAt: string | null;
  createdAt: string;
}

const TYPE_META: Record<string, { icon: LucideIcon; tone: string; label: string }> = {
  DAILY_REMINDER: { icon: Bell, tone: "bg-primary/10 text-primary", label: "Daily reminder" },
  VOCAB_REVIEW: { icon: BookMarked, tone: "bg-sky/12 text-sky", label: "Review" },
  HOMEWORK: { icon: ClipboardList, tone: "bg-warning/15 text-[oklch(0.55_0.13_70)] dark:text-warning", label: "Homework" },
  STREAK: { icon: Flame, tone: "bg-destructive/10 text-destructive", label: "Streak" },
  LEVEL: { icon: GraduationCap, tone: "bg-primary/10 text-primary", label: "Level" },
  SYSTEM: { icon: Megaphone, tone: "bg-muted text-muted-foreground", label: "System" },
};

export function NotificationCenter({ items }: { items: NotificationView[] }) {
  const router = useRouter();
  const [filter, setFilter] = useState<"all" | "unread" | "read">("all");
  const { pending, run } = useAction();
  const unread = items.filter((n) => !n.readAt).length;
  const shown = items.filter((n) => (filter === "all" ? true : filter === "unread" ? !n.readAt : !!n.readAt));

  const open = (n: NotificationView) => {
    if (!n.readAt) void run(() => markNotificationReadAction(n.id), { success: false });
    if (n.href) router.push(n.href);
  };

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="inline-flex rounded-lg bg-muted p-1">
          {(["all", "unread", "read"] as const).map((f) => (
            <button
              key={f}
              onClick={() => setFilter(f)}
              className={cn("cursor-pointer rounded-md px-3 py-1 text-xs font-medium capitalize text-muted-foreground transition", filter === f && "bg-card text-foreground shadow-sm")}
            >
              {f}
              {f === "unread" && unread > 0 && <span className="ml-1 tabular-nums opacity-70">{unread}</span>}
            </button>
          ))}
        </div>
        <div className="flex gap-1.5">
          <Button size="sm" variant="outline" disabled={!unread || pending} onClick={() => void run(() => markAllNotificationsReadAction())}>
            <CheckCheck /> Mark all read
          </Button>
          <ConfirmDialog
            trigger={
              <Button size="sm" variant="ghost" disabled={items.every((n) => !n.readAt)}>
                <Trash2 /> Clear read
              </Button>
            }
            title="Clear read notifications?"
            description="All notifications you've already read will be deleted."
            confirmLabel="Clear"
            onConfirm={async () => void (await run(() => clearReadNotificationsAction()))}
          />
        </div>
      </div>

      {shown.length === 0 ? (
        <EmptyState icon={BellOff} title={filter === "unread" ? "You're all caught up" : "No notifications"} description="Reminders and level updates will appear here." />
      ) : (
        <ul className="divide-y overflow-hidden rounded-xl border bg-card">
          <AnimatePresence initial={false}>
            {shown.map((n) => {
              const meta = TYPE_META[n.type] ?? TYPE_META.SYSTEM!;
              const Icon = meta.icon;
              return (
                <motion.li key={n.id} layout initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0, height: 0 }} className={cn("group flex items-start gap-3 p-3 sm:p-4", !n.readAt && "bg-primary/[0.03]")}>
                  <span className={cn("mt-0.5 flex size-8 shrink-0 items-center justify-center rounded-lg", meta.tone)}>
                    <Icon className="size-4" />
                  </span>
                  <button className="min-w-0 flex-1 cursor-pointer text-left" onClick={() => open(n)}>
                    <div className="flex items-center gap-2">
                      {!n.readAt && <span className="size-1.5 shrink-0 rounded-full bg-primary" aria-label="Unread" />}
                      <p className={cn("truncate text-sm", !n.readAt ? "font-semibold" : "font-medium")}>{n.title}</p>
                    </div>
                    <p className="mt-0.5 text-xs text-muted-foreground">{n.body}</p>
                    <p className="mt-1 text-[11px] text-muted-foreground/80">
                      {meta.label} · {formatDistanceToNow(new Date(n.createdAt), { addSuffix: true })}
                    </p>
                  </button>
                  <div className="flex shrink-0 gap-0.5 sm:opacity-0 sm:transition sm:group-hover:opacity-100 sm:focus-within:opacity-100">
                    <Tooltip content={n.readAt ? "Mark as unread" : "Mark as read"}>
                      <Button
                        size="icon-sm"
                        variant="ghost"
                        aria-label={n.readAt ? "Mark as unread" : "Mark as read"}
                        onClick={() => void run(() => (n.readAt ? markNotificationUnreadAction(n.id) : markNotificationReadAction(n.id)), { success: false })}
                      >
                        {n.readAt ? <Mail /> : <MailOpen />}
                      </Button>
                    </Tooltip>
                    <Tooltip content="Delete">
                      <Button size="icon-sm" variant="ghost" className="text-destructive hover:text-destructive" aria-label="Delete notification" onClick={() => void run(() => deleteNotificationAction(n.id))}>
                        <Trash2 />
                      </Button>
                    </Tooltip>
                  </div>
                </motion.li>
              );
            })}
          </AnimatePresence>
        </ul>
      )}
    </div>
  );
}
