import { cookies } from "next/headers";
import { db } from "@/lib/db";
import { getLearningContext } from "@/lib/dal/context";
import { hashToken } from "@/lib/auth/crypto";
import { SESSION_COOKIE } from "@/lib/auth/session";
import { PageHeader } from "@/components/ui/misc";
import { SettingsView } from "@/components/settings/settings-forms";

export const metadata = { title: "Settings" };

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
  const { tab } = await searchParams;
  const { user, settings } = await getLearningContext();
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  const otherSessions = await db.authSession.count({
    where: { userId: user.id, expiresAt: { gt: new Date() }, ...(token ? { tokenHash: { not: hashToken(token) } } : {}) },
  });
  const theme = settings.theme === "dark" || settings.theme === "system" ? settings.theme : "light";
  return (
    <>
      <PageHeader title="Settings" description="Your profile, preferences and account security." />
      <SettingsView
        learner={user.role === "USER"}
        tab={tab === "preferences" || tab === "security" ? tab : "profile"}
        profile={{
          fullName: user.profile?.fullName ?? "",
          className: user.profile?.className ?? "",
          bio: user.profile?.bio ?? "",
          avatarUrl: user.profile?.avatarUrl ?? "",
          email: user.email,
        }}
        preferences={{
          theme,
          timezone: settings.timezone,
          dailyTargetMinutes: settings.dailyTargetMinutes,
        }}
        security={{ verified: !!user.emailVerifiedAt, email: user.email, otherSessions }}
      />
    </>
  );
}
