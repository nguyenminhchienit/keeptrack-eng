import { requireTeacher } from "@/lib/dal/context";
import { loadTeachingProgress } from "@/features/classrooms/queries";
import { PageHeader } from "@/components/ui/misc";
import { ProgressOverview } from "@/components/classes/progress-overview";

export const metadata = { title: "Learner Progress" };

export default async function TeachingProgressPage() {
  const user = await requireTeacher();
  const classes = await loadTeachingProgress(user);
  return (
    <div>
      <PageHeader
        title="Learner Progress"
        description="Every learner in your classes at a glance. Open a learner to see their full dashboard and 267-cell sheet (read-only)."
      />
      <ProgressOverview classes={classes} showTeacher={user.role === "ADMIN"} />
    </div>
  );
}
