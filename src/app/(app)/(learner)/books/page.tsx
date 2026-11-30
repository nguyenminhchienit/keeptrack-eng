import Link from "next/link";
import { Suspense } from "react";
import { GraduationCap } from "lucide-react";
import { getLearningContext } from "@/lib/dal/context";
import { todayKey } from "@/lib/dates";
import { loadBooks } from "@/features/books/queries";
import { BooksView } from "@/components/books/books-view";
import { EmptyState } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";

export const metadata = { title: "My Books" };

export default async function BooksPage() {
  const { user, enrollment, timezone } = await getLearningContext();
  if (!enrollment) {
    return (
      <EmptyState
        icon={GraduationCap}
        title="No English level selected"
        description="Your teacher adds you to a class and its level. Books for that level will show up here."
        action={
          <Button asChild>
            <Link href="/levels">My levels</Link>
          </Button>
        }
      />
    );
  }
  const data = await loadBooks(user.id, enrollment, timezone);
  return (
    <Suspense>
      <BooksView data={data} today={todayKey(timezone)} levelName={enrollment.level.name} />
    </Suspense>
  );
}
