import Link from "next/link";
import { ArrowRight, Plus, School, TrendingUp, Users } from "lucide-react";
import { requireTeacher } from "@/lib/dal/context";
import { classroomFormOptions, loadTeachingProgress } from "@/features/classrooms/queries";
import { Badge, EmptyState, PageHeader } from "@/components/ui/misc";
import { Button } from "@/components/ui/button";
import { ClassroomFormDialog } from "@/components/classes/class-dialogs";
import { PercentRing } from "@/components/classes/member-progress";

export const metadata = { title: "My Classes" };

export default async function ClassesPage() {
  const user = await requireTeacher();
  const [classes, options] = await Promise.all([loadTeachingProgress(user), classroomFormOptions(user)]);
  const newButton = (
    <Button>
      <Plus /> New class
    </Button>
  );
  return (
    <div>
      <PageHeader
        title="My Classes"
        description={user.role === "ADMIN" ? "All classes. Create classes, assign teachers and manage members." : "Create your classes and add learners. Learner accounts can only be created here or by an administrator."}
        actions={
          <>
            {user.role !== "ADMIN" && (
              <Button asChild variant="outline">
                <Link href="/teaching/progress">
                  <TrendingUp /> Learner progress
                </Link>
              </Button>
            )}
            <ClassroomFormDialog options={options} trigger={newButton} />
          </>
        }
      />
      {classes.length === 0 ? (
        <EmptyState icon={School} title="No classes yet" description="Create a class, then add learners to give them access to its level." action={<ClassroomFormDialog options={options} trigger={newButton} />} />
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          {classes.map((c) => (
            <Link key={c.id} href={`/classes/${c.id}`} className="group kt-lift flex flex-col rounded-2xl border bg-card p-5 shadow-soft transition-colors hover:border-foreground/20">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex items-start gap-2">
                    <p className="line-clamp-2 font-semibold leading-snug">{c.name}</p>
                    <Badge variant="ink" className="mt-0.5 shrink-0">{c.levelCode}</Badge>
                  </div>
                  <p className="mt-0.5 truncate text-xs text-muted-foreground">{c.schedule ?? "No schedule set"}</p>
                </div>
                <PercentRing value={c.averagePercent} />
              </div>
              {c.members.length > 0 && (
                <div className="mt-4 flex -space-x-2">
                  {c.members.slice(0, 6).map((m) => (
                    <span key={m.userId} title={`${m.name}: ${m.overallPercent}%`} className="flex size-7 items-center justify-center rounded-full border-2 border-card bg-foreground text-[10px] font-semibold text-background">
                      {m.name.split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase()}
                    </span>
                  ))}
                  {c.members.length > 6 && <span className="flex size-7 items-center justify-center rounded-full border-2 border-card bg-muted text-[10px] font-medium">+{c.members.length - 6}</span>}
                </div>
              )}
              <div className="mt-auto flex items-center justify-between gap-2 pt-4 text-xs text-muted-foreground">
                <span className="flex min-w-0 items-center gap-1.5">
                  <Users className="size-3.5 shrink-0" /> {c.members.length} learner{c.members.length === 1 ? "" : "s"} · avg {c.averagePercent}%
                  {user.role === "ADMIN" && <span className="truncate"> · {c.teacherName}</span>}
                </span>
                <span className="flex shrink-0 items-center gap-1 font-medium text-foreground">
                  Progress <ArrowRight className="size-3.5 transition-transform group-hover:translate-x-0.5" />
                </span>
              </div>
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}
