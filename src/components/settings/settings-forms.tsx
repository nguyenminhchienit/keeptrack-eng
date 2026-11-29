"use client";

import { useState, useTransition } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useTheme } from "next-themes";
import { toast } from "sonner";
import { CheckCircle2, LogOut, MailWarning, Monitor, Moon, Palette, Shield, Sun, User } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { Badge, Field } from "@/components/ui/misc";
import { Avatar, Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/primitives";
import { ConfirmDialog } from "@/components/ui/dialog";
import { FileUploadButton } from "@/components/ui/file-upload";
import { useAction } from "@/hooks/use-action";
import { cn } from "@/lib/utils";
import { signOutOtherSessionsAction, updatePreferencesAction, updateProfileAction, type PreferencesInput } from "@/features/settings/actions";
import { changePasswordAction, resendVerificationAction } from "@/features/auth/actions";
import { TimezoneSelect } from "./timezone-select";

function Section({ title, description, children }: { title: string; description?: string; children: React.ReactNode }) {
  return (
    <section className="rounded-xl border bg-card p-4 sm:p-5">
      <h2 className="text-sm font-semibold">{title}</h2>
      {description && <p className="mt-0.5 text-xs text-muted-foreground">{description}</p>}
      <div className="mt-4">{children}</div>
    </section>
  );
}

export interface ProfileValue {
  fullName: string;
  className: string;
  bio: string;
  avatarUrl: string;
  email: string;
}

function ProfileForm({ initial }: { initial: ProfileValue }) {
  const [v, setV] = useState(initial);
  const { pending, run } = useAction();
  return (
    <Section title="Profile" description="Shown on your Keep-Track Sheet.">
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          void run(() => updateProfileAction({ fullName: v.fullName, className: v.className, bio: v.bio, avatarUrl: v.avatarUrl }));
        }}
      >
        <div className="flex items-center gap-4">
          <Avatar name={v.fullName || "?"} src={v.avatarUrl || null} className="size-16 text-lg" />
          <div className="flex flex-wrap gap-2">
            <FileUploadButton label="Upload photo" onUploaded={(url) => setV((p) => ({ ...p, avatarUrl: url }))} />
            {v.avatarUrl && (
              <Button type="button" size="sm" variant="ghost" onClick={() => setV((p) => ({ ...p, avatarUrl: "" }))}>
                Remove
              </Button>
            )}
          </div>
        </div>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="Full name" htmlFor="s-name">
            <Input id="s-name" value={v.fullName} onChange={(e) => setV((p) => ({ ...p, fullName: e.target.value }))} required />
          </Field>
          <Field label="Class / course" htmlFor="s-class">
            <Input id="s-class" value={v.className} onChange={(e) => setV((p) => ({ ...p, className: e.target.value }))} />
          </Field>
        </div>
        <Field label="Email" htmlFor="s-email" hint="Contact an administrator to change your email.">
          <Input id="s-email" value={v.email} disabled />
        </Field>
        <Field label="Bio" htmlFor="s-bio">
          <Textarea id="s-bio" value={v.bio} maxLength={500} onChange={(e) => setV((p) => ({ ...p, bio: e.target.value }))} placeholder="A little about your English journey…" />
        </Field>
        <div className="flex justify-end">
          <Button type="submit" loading={pending}>
            Save profile
          </Button>
        </div>
      </form>
    </Section>
  );
}

const THEMES = [
  { value: "light", label: "Light", icon: Sun },
  { value: "dark", label: "Dark", icon: Moon },
  { value: "system", label: "System", icon: Monitor },
] as const;

function PreferencesForm({ initial, learner }: { initial: PreferencesInput; learner: boolean }) {
  const [v, setV] = useState(initial);
  const { setTheme } = useTheme();
  const { pending, run } = useAction();
  const set = <K extends keyof PreferencesInput>(k: K, val: PreferencesInput[K]) => setV((p) => ({ ...p, [k]: val }));
  return (
    <form
      className="space-y-4"
      onSubmit={(e) => {
        e.preventDefault();
        void run(() => updatePreferencesAction(v), { onSuccess: () => setTheme(v.theme) });
      }}
    >
      <Section title="Appearance">
        <div className="grid grid-cols-3 gap-2">
          {THEMES.map((t) => (
            <button
              key={t.value}
              type="button"
              aria-pressed={v.theme === t.value}
              onClick={() => {
                set("theme", t.value);
                setTheme(t.value);
              }}
              className={cn("flex cursor-pointer flex-col items-center gap-1.5 rounded-lg border p-3 text-xs font-medium transition", v.theme === t.value ? "border-primary bg-primary/5 text-primary" : "hover:bg-accent")}
            >
              <t.icon className="size-4" /> {t.label}
            </button>
          ))}
        </div>
      </Section>
      <Section title={learner ? "Study preferences" : "Region"}>
        <div className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            {learner && (
              <Field label="Daily study target (minutes)" htmlFor="pf-target">
                <Input id="pf-target" type="number" min={5} max={720} value={v.dailyTargetMinutes} onChange={(e) => set("dailyTargetMinutes", Number(e.target.value))} required />
              </Field>
            )}
            <Field label="Timezone" htmlFor="pf-tz" hint="Used for streaks, daily totals and reminders.">
              <TimezoneSelect id="pf-tz" value={v.timezone} onChange={(tz) => set("timezone", tz)} />
            </Field>
          </div>
        </div>
      </Section>
      <div className="flex justify-end">
        <Button type="submit" loading={pending}>
          Save preferences
        </Button>
      </div>
    </form>
  );
}

function SecurityPanel({ verified, email, otherSessions }: { verified: boolean; email: string; otherSessions: number }) {
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [confirm, setConfirm] = useState("");
  const { pending, run } = useAction();
  const [resending, startResend] = useTransition();
  return (
    <div className="space-y-4">
      <Section title="Email verification">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2 text-sm">
            {verified ? <CheckCircle2 className="size-4 text-success" /> : <MailWarning className="size-4 text-[oklch(0.55_0.13_70)] dark:text-warning" />}
            <span>{email}</span>
            {verified ? <Badge variant="success">Verified</Badge> : <Badge variant="warning">Not verified</Badge>}
          </div>
          {!verified && (
            <Button
              size="sm"
              variant="outline"
              loading={resending}
              onClick={() =>
                startResend(async () => {
                  const res = await resendVerificationAction();
                  if (res.ok) toast.success(res.message);
                  else toast.error(res.error);
                })
              }
            >
              Resend verification email
            </Button>
          )}
        </div>
      </Section>
      <Section title="Change password" description="You'll stay signed in here; other devices are signed out.">
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (next !== confirm) return void toast.error("New passwords do not match.");
            void run(() => changePasswordAction({ current, next }), {
              onSuccess: () => {
                setCurrent("");
                setNext("");
                setConfirm("");
              },
            });
          }}
        >
          <Field label="Current password" htmlFor="sec-cur">
            <Input id="sec-cur" type="password" autoComplete="current-password" value={current} onChange={(e) => setCurrent(e.target.value)} required />
          </Field>
          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="New password" htmlFor="sec-new" hint="At least 8 characters, with a letter and a number.">
              <Input id="sec-new" type="password" autoComplete="new-password" value={next} onChange={(e) => setNext(e.target.value)} required />
            </Field>
            <Field label="Confirm new password" htmlFor="sec-confirm">
              <Input id="sec-confirm" type="password" autoComplete="new-password" value={confirm} onChange={(e) => setConfirm(e.target.value)} required />
            </Field>
          </div>
          <div className="flex justify-end">
            <Button type="submit" loading={pending}>
              Update password
            </Button>
          </div>
        </form>
      </Section>
      <Section title="Sessions" description={`You are signed in on ${otherSessions} other device${otherSessions === 1 ? "" : "s"}.`}>
        <ConfirmDialog
          trigger={
            <Button variant="outline" disabled={otherSessions === 0}>
              <LogOut /> Sign out of all other devices
            </Button>
          }
          title="Sign out other devices?"
          description="Every other browser or device will need to sign in again."
          confirmLabel="Sign out"
          onConfirm={async () => void (await run(() => signOutOtherSessionsAction()))}
        />
      </Section>
    </div>
  );
}

export function SettingsView({
  tab,
  profile,
  preferences,
  security,
  learner = true,
}: {
  learner?: boolean;
  tab: string;
  profile: ProfileValue;
  preferences: PreferencesInput;
  security: { verified: boolean; email: string; otherSessions: number };
}) {
  const router = useRouter();
  const params = useSearchParams();
  return (
    <Tabs
      defaultValue={tab}
      onValueChange={(t) => {
        const sp = new URLSearchParams(params.toString());
        sp.set("tab", t);
        router.replace(`/settings?${sp.toString()}`, { scroll: false });
      }}
    >
      <TabsList>
        <TabsTrigger value="profile">
          <User /> Profile
        </TabsTrigger>
        <TabsTrigger value="preferences">
          <Palette /> Preferences
        </TabsTrigger>
        <TabsTrigger value="security">
          <Shield /> Security
        </TabsTrigger>
      </TabsList>
      <div className="max-w-3xl">
        <TabsContent value="profile">
          <ProfileForm initial={profile} />
        </TabsContent>
        <TabsContent value="preferences">
          <PreferencesForm initial={preferences} learner={learner} />
        </TabsContent>
        <TabsContent value="security">
          <SecurityPanel {...security} />
        </TabsContent>
      </div>
    </Tabs>
  );
}
