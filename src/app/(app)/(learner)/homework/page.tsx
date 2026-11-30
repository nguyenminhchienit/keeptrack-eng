import Link from "next/link";
import { Suspense } from "react";
import { GraduationCap } from "lucide-react";
import { getLearningContext } from "@/lib/dal/context";
import { todayKey } from "@/lib/dates";
import { loadHomework } from "@/features/homework/queries";
import { HomeworkView } from "@/components/homework/homework-view";
import { EmptyState } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";

export const metadata = { title: "Homework & Units" };

export default async function HomeworkPage() {
  const { user, enrollment, timezone } = await getLearningContext();
  if (!enrollment) {
    return (
      <EmptyState
        icon={GraduationCap}
        title="No English level selected"
        description="Your teacher adds you to a class and its level. Its homework and units will show up here."
        action={
          <Button asChild>
            <Link href="/levels">My levels</Link>
          </Button>
        }
      />
    );
  }
  const data = await loadHomework(user.id, enrollment, timezone);
  return (
    <Suspense>
      <HomeworkView data={data} today={todayKey(timezone)} levelName={enrollment.level.name} />
    </Suspense>
  );
}
