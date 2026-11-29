import Link from "next/link";
import { GraduationCap } from "lucide-react";
import { db } from "@/lib/db";
import { getLearningContext } from "@/lib/dal/context";
import { loadSheet } from "@/features/tracking/sheet";
import { KeepTrackSheetView } from "@/components/keep-track/sheet-view";
import { EmptyState } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";

export const metadata = { title: "My Keep-Track Sheet" };

export default async function SheetPage() {
  const { user, enrollment, timezone } = await getLearningContext();
  if (!enrollment) {
    return (
      <EmptyState
        icon={GraduationCap}
        title="No English level selected"
        description="Enroll in a level to get your Keep-Track Sheet."
        action={
          <Button asChild>
            <Link href="/levels">Browse levels</Link>
          </Button>
        }
      />
    );
  }
  const [{ sections, today }, motivations] = await Promise.all([
    loadSheet(user.id, enrollment, timezone),
    db.userMotivation.findMany({ where: { userId: user.id }, orderBy: { displayOrder: "asc" }, select: { id: true, text: true } }),
  ]);

  return (
    <KeepTrackSheetView
      sections={sections}
      today={today}
      rules={enrollment.templateVersion.rules.map((r) => r.text)}
      motivations={motivations}
      profile={{ fullName: user.profile?.fullName ?? user.email, className: user.profile?.className ?? "" }}
      levelName={enrollment.level.name}
    />
  );
}
