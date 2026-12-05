import Link from "next/link";
import { ArrowRight, BookOpenText, Headphones, Mic, PencilLine, type LucideIcon } from "lucide-react";
import { isAiConfigured } from "@/lib/ai/groq";
import { PageHeader } from "@/components/ui/misc";
import { AiNotReady } from "@/components/vocabulary/generate-dialog";

export const metadata = { title: "Practice" };

const SKILLS: { href: string; title: string; vi: string; text: string; icon: LucideIcon }[] = [
  { href: "/practice/listening", title: "Listening", vi: "Nghe", text: "Dictation: hear a sentence, type it, see every word you missed.", icon: Headphones },
  { href: "/practice/speaking", title: "Speaking", vi: "Nói", text: "Pronunciation, answering questions and conversations with an AI partner.", icon: Mic },
  { href: "/practice/reading", title: "Reading", vi: "Đọc", text: "Short texts at your level with key words and quiz questions.", icon: BookOpenText },
  { href: "/practice/writing", title: "Writing", vi: "Viết", text: "Write with grammar patterns or translate from Vietnamese.", icon: PencilLine },
];

export default function PracticeHubPage() {
  return (
    <>
      <PageHeader title="Practice" description="Train the four skills at your level. The AI checks your work and explains what to improve." />
      {!isAiConfigured() && (
        <div className="mb-4">
          <AiNotReady />
        </div>
      )}
      <div className="kt-stagger grid gap-3 sm:grid-cols-2">
        {SKILLS.map((s) => (
          <Link
            key={s.href}
            href={s.href}
            className="kt-lift group flex items-start gap-4 rounded-2xl border bg-card p-4 shadow-soft transition-colors hover:border-foreground/25 sm:p-5"
          >
            <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-foreground text-background">
              <s.icon className="size-5" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="flex items-center gap-2">
                <span className="text-base font-semibold tracking-tight">{s.title}</span>
                <span className="text-xs text-muted-foreground">{s.vi}</span>
              </span>
              <span className="mt-1 block text-sm text-muted-foreground">{s.text}</span>
            </span>
            <ArrowRight className="mt-1 size-4 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5" />
          </Link>
        ))}
      </div>
    </>
  );
}
