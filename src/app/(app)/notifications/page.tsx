import { db } from "@/lib/db";
import { getLearningContext } from "@/lib/dal/context";
import { parseJson } from "@/lib/utils";
import { PageHeader } from "@/components/ui/misc";
import { NotificationCenter } from "@/components/notifications/notification-center";
import { NotificationPreferences } from "@/components/notifications/notification-preferences";

export const metadata = { title: "Notifications" };

export default async function NotificationsPage() {
  const { user, settings } = await getLearningContext();
  const items = await db.notification.findMany({ where: { userId: user.id }, orderBy: { createdAt: "desc" }, take: 200 });
  return (
    <>
      <PageHeader title="Notifications" description="Reminders, deadlines and level updates." />
      <div className="grid gap-6 lg:grid-cols-[1fr_360px]">
        <NotificationCenter
          items={items.map((n) => ({
            id: n.id,
            type: n.type,
            title: n.title,
            body: n.body,
            href: n.href,
            readAt: n.readAt?.toISOString() ?? null,
            createdAt: n.createdAt.toISOString(),
          }))}
        />
        <div>
          <NotificationPreferences
            initial={{
              notifyDaily: settings.notifyDaily,
              notifyVocab: settings.notifyVocab,
              notifyHomework: settings.notifyHomework,
              notifyStreak: settings.notifyStreak,
              notifyLevels: settings.notifyLevels,
              browserNotifications: settings.browserNotifications,
              reminderTime: settings.reminderTime,
              preferredStudyDays: parseJson<number[]>(settings.preferredStudyDays, [0, 1, 2, 3, 4, 5, 6]),
              timezone: settings.timezone,
            }}
          />
        </div>
      </div>
    </>
  );
}
