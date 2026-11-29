import { requireLearner } from "@/lib/dal/context";

// The tracking workspace (dashboard, sheet, attendance, homework…) is for learners only.
// Teachers and administrators are redirected to the pages they manage.
export default async function LearnerLayout({ children }: { children: React.ReactNode }) {
  await requireLearner();
  return children;
}
