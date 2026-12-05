import { getLearningContext } from "@/lib/dal/context";
import { isAiConfigured } from "@/lib/ai/groq";
import { PageHeader } from "@/components/ui/misc";
import { BackToPractice } from "@/components/skills/shared";
import { PracticeView } from "@/components/practice/practice-view";
import { toCefr } from "@/features/vocabulary/ai";
import { listSavedStructures } from "@/features/practice/queries";

export const metadata = { title: "Sentence Practice" };

export default async function PracticePage() {
  const { user, enrollment } = await getLearningContext();
  const saved = await listSavedStructures(user.id);
  return (
    <>
      <PageHeader
        eyebrow={<BackToPractice />}
        title="Sentence Practice"
        description="Write sentences with a grammar pattern or translate from Vietnamese — the AI scores your grammar and explains what to fix, at the level you choose."
      />
      <PracticeView defaultLevel={toCefr(enrollment?.level.code)} aiReady={isAiConfigured()} saved={saved} />
    </>
  );
}
