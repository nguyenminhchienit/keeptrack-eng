import { getLearningContext } from "@/lib/dal/context";
import { isAiConfigured } from "@/lib/ai/groq";
import { PageHeader } from "@/components/ui/misc";
import { BackToPractice } from "@/components/skills/shared";
import { SpeakingView } from "@/components/skills/speaking-view";
import { toCefr } from "@/features/vocabulary/ai";

export const metadata = { title: "Speaking practice" };

export default async function SpeakingPracticePage() {
  const { enrollment } = await getLearningContext();
  return (
    <>
      <PageHeader eyebrow={<BackToPractice />} title="Speaking" description="Read sentences aloud, answer questions out loud, or have a whole conversation with an AI partner and get it scored." />
      <SpeakingView defaultLevel={toCefr(enrollment?.level.code)} aiReady={isAiConfigured()} />
    </>
  );
}
