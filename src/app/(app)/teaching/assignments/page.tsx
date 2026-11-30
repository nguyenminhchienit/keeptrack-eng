import { requireTeacher } from "@/lib/dal/context";
import { isAiConfigured } from "@/lib/ai/groq";
import { loadAssignments } from "@/features/assignments/queries";
import { PageHeader } from "@/components/ui/misc";
import { AssignmentsManager } from "@/components/assignments/assignments-manager";

export const metadata = { title: "Assignments" };

export default async function AssignmentsPage() {
  const user = await requireTeacher();
  const data = await loadAssignments(user);
  return (
    <div>
      <PageHeader
        title="Assignments"
        description="Give homework, books and vocabulary lists to a class. Each learner gets their own copy in their Homework, My Books or Vocabulary page."
      />
      <AssignmentsManager data={data} aiReady={isAiConfigured()} />
    </div>
  );
}
