"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/misc";
import { Switch } from "@/components/ui/primitives";
import { useAction } from "@/hooks/use-action";
import { cn } from "@/lib/utils";
import { updateNotificationPrefsAction, type NotificationPrefsInput } from "@/features/notifications/actions";
import { TimezoneSelect } from "@/components/settings/timezone-select";

const TOGGLES: { key: keyof NotificationPrefsInput; label: string; hint: string }[] = [
  { key: "notifyDaily", label: "Daily study reminder", hint: "If you haven't studied by your reminder time." },
  { key: "notifyVocab", label: "Vocabulary reviews", hint: "Words and spaced repetition cells due." },
  { key: "notifyHomework", label: "Homework deadlines", hint: "Tasks due today, tomorrow or overdue." },
  { key: "notifyStreak", label: "Streak reminders", hint: "In the evening when your streak is at risk." },
  { key: "notifyLevels", label: "Level progression", hint: "Enrollments and level completions." },
];

const DAYS = [
  { n: 1, label: "Mon" },
  { n: 2, label: "Tue" },
  { n: 3, label: "Wed" },
  { n: 4, label: "Thu" },
  { n: 5, label: "Fri" },
  { n: 6, label: "Sat" },
  { n: 0, label: "Sun" },
];

export function NotificationPreferences({ initial }: { initial: NotificationPrefsInput }) {
  const [v, setV] = useState(initial);
  const [permission, setPermission] = useState<NotificationPermission | "unsupported">("default");
  const { pending, run } = useAction();

  useEffect(() => {
    setPermission(typeof window !== "undefined" && "Notification" in window ? Notification.permission : "unsupported");
  }, []);

  const toggleBrowser = async (on: boolean) => {
    if (!on) return setV((p) => ({ ...p, browserNotifications: false }));
    if (permission === "unsupported") return toast.error("This browser does not support notifications.");
    const result = permission === "granted" ? "granted" : await Notification.requestPermission();
    setPermission(result);
    if (result === "granted") {
      setV((p) => ({ ...p, browserNotifications: true }));
      new Notification("KeepTrack English", { body: "Browser notifications are on." });
    } else {
      toast.error("Permission was not granted. Enable notifications for this site in your browser settings.");
    }
  };

  return (
    <form
      className="space-y-5 rounded-xl border bg-card p-4 sm:p-5"
      onSubmit={(e) => {
        e.preventDefault();
        void run(() => updateNotificationPrefsAction(v));
      }}
    >
      <div>
        <h2 className="text-sm font-semibold">Preferences</h2>
        <p className="text-xs text-muted-foreground">Choose what we remind you about and when.</p>
      </div>
      <div className="space-y-1">
        {TOGGLES.map((t) => (
          <label key={t.key} className="flex cursor-pointer items-center justify-between gap-3 rounded-lg px-1 py-2 hover:bg-muted/40">
            <span>
              <span className="block text-sm">{t.label}</span>
              <span className="block text-[11px] text-muted-foreground">{t.hint}</span>
            </span>
            <Switch checked={v[t.key] as boolean} onCheckedChange={(c) => setV((p) => ({ ...p, [t.key]: c }))} />
          </label>
        ))}
      </div>
      <Field label="Reminder time" htmlFor="np-time">
        <Input id="np-time" type="time" value={v.reminderTime} onChange={(e) => setV((p) => ({ ...p, reminderTime: e.target.value }))} required />
      </Field>
      <Field label="Preferred study days" hint="Daily reminders are only sent on these days.">
        <div className="flex flex-wrap gap-1.5">
          {DAYS.map((d) => {
            const on = v.preferredStudyDays.includes(d.n);
            return (
              <button
                key={d.n}
                type="button"
                aria-pressed={on}
                onClick={() => setV((p) => ({ ...p, preferredStudyDays: on ? p.preferredStudyDays.filter((x) => x !== d.n) : [...p.preferredStudyDays, d.n] }))}
                className={cn("h-8 w-11 cursor-pointer rounded-lg border text-xs font-medium transition", on ? "border-primary bg-primary/10 text-primary" : "text-muted-foreground hover:bg-accent")}
              >
                {d.label}
              </button>
            );
          })}
        </div>
      </Field>
      <Field label="Timezone" htmlFor="np-tz">
        <TimezoneSelect id="np-tz" value={v.timezone} onChange={(tz) => setV((p) => ({ ...p, timezone: tz }))} />
      </Field>
      <label className="flex items-center justify-between gap-3 rounded-lg border p-3">
        <span>
          <span className="block text-sm">Browser notifications</span>
          <span className="block text-[11px] text-muted-foreground">
            {permission === "unsupported" ? "Not supported in this browser." : permission === "denied" ? "Blocked in your browser settings." : "Show reminders as system notifications while the app is open."}
          </span>
        </span>
        <Switch checked={v.browserNotifications} onCheckedChange={(c) => void toggleBrowser(c)} disabled={permission === "unsupported"} />
      </label>
      <Button type="submit" loading={pending} className="w-full">
        Save preferences
      </Button>
    </form>
  );
}
