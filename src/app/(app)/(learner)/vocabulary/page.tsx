import { getLearningContext } from "@/lib/dal/context";
import { isAiConfigured } from "@/lib/ai/groq";
import { PageHeader } from "@/components/ui/misc";
import { VocabularyView } from "@/components/vocabulary/vocabulary-view";
import { getUserVocabularyLevels, getVocabularyStats, listCollections, listVocabulary } from "@/features/vocabulary/queries";

export const metadata = { title: "Vocabulary & Flashcards" };

export default async function VocabularyPage() {
  const { user, enrollment } = await getLearningContext();
  const [items, collections, levels, stats] = await Promise.all([
    listVocabulary(user.id),
    listCollections(user.id),
    getUserVocabularyLevels(user.id),
    getVocabularyStats(user.id, enrollment?.levelId ?? null),
  ]);
  return (
    <>
      <PageHeader
        title="Vocabulary & Flashcards"
        description={`${stats.total} word(s) in ${enrollment?.level.name ?? "all levels"} · ${stats.due} due · ${stats.mastered} mastered · ${stats.learnedThisWeek} added this week`}
      />
      <VocabularyView items={items} collections={collections} levels={levels} currentLevelId={enrollment?.levelId ?? null} aiReady={isAiConfigured()} />
    </>
  );
}
