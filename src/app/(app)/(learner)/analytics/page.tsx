import { getLearningContext } from "@/lib/dal/context";
import { PageHeader } from "@/components/ui/misc";
import { getAnalytics, parseFilter } from "@/features/analytics/queries";
import { AnalyticsView } from "@/components/analytics/analytics-view";

export const metadata = { title: "Analytics" };

export default async function AnalyticsPage({ searchParams }: { searchParams: Promise<{ range?: string; from?: string; to?: string; scope?: string }> }) {
  const sp = await searchParams;
  const { user, enrollment, timezone } = await getLearningContext();
  const filter = parseFilter(enrollment ? sp : { ...sp, scope: "all" }, timezone);
  const data = await getAnalytics(user.id, timezone, filter, enrollment?.id ?? null);
  return (
    <>
      <PageHeader title="Analytics & Reports" description="Every number here is calculated from your real study records." />
      <AnalyticsView data={data} userName={user.profile?.fullName ?? user.email} />
    </>
  );
}
