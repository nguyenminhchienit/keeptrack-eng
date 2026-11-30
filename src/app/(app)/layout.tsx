import { redirect } from "next/navigation";
import { db } from "@/lib/db";
import { getLearningContext } from "@/lib/dal/context";
import { Sidebar, MobileNav } from "@/components/layout/sidebar";
import { LevelSwitcher, NotificationBell, ThemeToggle, UserMenu } from "@/components/layout/topbar";
import { VerifyEmailBanner } from "@/components/layout/verify-banner";
import { BrowserNotifier } from "@/components/layout/browser-notifier";
import { ThemeSync } from "@/components/layout/theme-sync";
import { generateReminders } from "@/features/notifications/service";
import { ROLE_LABELS } from "@/lib/constants";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const { user, settings, enrollments, enrollment } = await getLearningContext();
  // Accounts created by a teacher/admin must replace their temporary password first.
  if (user.mustChangePassword) redirect("/change-password");
  const learner = user.role === "USER";
  if (learner) await generateReminders(user.id, enrollment?.id ?? null, settings).catch((e) => console.error("[reminders]", e));
  const unread = await db.notification.count({ where: { userId: user.id, readAt: null } });
  const name = user.profile?.fullName ?? user.email;

  return (
    <div className="flex min-h-dvh">
      <Sidebar role={user.role} />
      <div className="flex min-w-0 flex-1 flex-col">
        <header className="sticky top-0 z-30 flex h-14 items-center gap-2 border-b border-border/60 bg-background/75 px-3 backdrop-blur-xl backdrop-saturate-150 sm:h-16 sm:px-6 lg:px-10">
          <MobileNav role={user.role} />
          {learner ? (
            <LevelSwitcher
              currentId={enrollment?.id ?? null}
              levels={enrollments.map((e) => ({ enrollmentId: e.id, code: e.level.code, name: e.level.name, status: e.status }))}
            />
          ) : (
            <span className="flex h-9 items-center gap-2 whitespace-nowrap rounded-full border bg-card px-3.5 text-[13px] shadow-soft">
              <span className="size-1.5 rounded-full bg-success" />
              {ROLE_LABELS[user.role as keyof typeof ROLE_LABELS] ?? user.role}
              <span className="hidden sm:inline">workspace</span>
            </span>
          )}
          <div className="ml-auto flex shrink-0 items-center gap-0.5 sm:gap-1">
            <ThemeToggle />
            <NotificationBell unread={unread} />
            <UserMenu name={name} email={user.email} avatarUrl={user.profile?.avatarUrl} role={user.role} />
          </div>
        </header>
        {!user.emailVerifiedAt && <VerifyEmailBanner />}
        <main className="mx-auto w-full max-w-[1320px] flex-1 px-3.5 py-5 pb-[max(1.25rem,env(safe-area-inset-bottom))] sm:px-6 sm:py-8 lg:px-10 lg:py-10">{children}</main>
      </div>
      <ThemeSync theme={settings.theme} />
      <BrowserNotifier enabled={settings.browserNotifications} />
    </div>
  );
}
