import { getLearningContext } from "@/lib/dal/context";
import { isAiConfigured } from "@/lib/ai/groq";
import { PageHeader } from "@/components/ui/misc";
import { BackToPractice } from "@/components/skills/shared";
import { ReadingView } from "@/components/skills/reading-view";
import { toCefr } from "@/features/vocabulary/ai";

export const metadata = { title: "Reading practice" };

export default async function ReadingPracticePage() {
  const { enrollment } = await getLearningContext();
  return (
    <>
      <PageHeader eyebrow={<BackToPractice />} title="Reading" description="Short texts at your level, with key words to save and questions to check you understood." />
      <ReadingView defaultLevel={toCefr(enrollment?.level.code)} aiReady={isAiConfigured()} />
    </>
  );
}
