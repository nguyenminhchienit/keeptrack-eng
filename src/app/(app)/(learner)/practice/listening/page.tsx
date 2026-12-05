import { getLearningContext } from "@/lib/dal/context";
import { isAiConfigured } from "@/lib/ai/groq";
import { PageHeader } from "@/components/ui/misc";
import { BackToPractice } from "@/components/skills/shared";
import { ListeningView } from "@/components/skills/listening-view";
import { toCefr } from "@/features/vocabulary/ai";

export const metadata = { title: "Listening practice" };

export default async function ListeningPracticePage() {
  const { enrollment } = await getLearningContext();
  return (
    <>
      <PageHeader eyebrow={<BackToPractice />} title="Listening" description="Dictation: listen to a sentence, type what you hear and see every word you missed." />
      <ListeningView defaultLevel={toCefr(enrollment?.level.code)} aiReady={isAiConfigured()} />
    </>
  );
}
