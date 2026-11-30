import Link from "next/link";
import { ArrowLeft, Clock, Sparkles, TrendingUp, Users } from "lucide-react";
import { requireTeacher } from "@/lib/dal/context";
import { classroomFormOptions, loadClassroom } from "@/features/classrooms/queries";
import { Badge, EmptyState, PageHeader, StatCard } from "@/components/ui/misc";
import { AddMemberDialog, DeleteClassroomButton, EditClassroomButton, MemberActions } from "@/components/classes/class-dialogs";
import { Button } from "@/components/ui/button";
import { MemberProgressCard } from "@/components/classes/member-progress";
import { formatMinutes } from "@/lib/utils";

export const metadata = { title: "Class" };

export default async function ClassroomPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const user = await requireTeacher();
  const [{ classroom, members }, options] = await Promise.all([loadClassroom(user, id), classroomFormOptions(user)]);
  const avg = members.length ? Math.round(members.reduce((a, m) => a + m.overallPercent, 0) / members.length) : 0;

  return (
    <div>
      <Link href="/classes" className="mb-3 inline-flex items-center gap-1 text-xs font-medium text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-3.5" /> All classes
      </Link>
      <PageHeader
        title={classroom.name}
        eyebrow={<Badge>{classroom.level.name === classroom.level.code ? classroom.level.code : `${classroom.level.code} · ${classroom.level.name}`}</Badge>}
        description={[classroom.schedule, `Teacher: ${classroom.teacher.profile?.fullName ?? classroom.teacher.email}`, classroom.description].filter(Boolean).join(" · ")}
        actions={
          <>
            <EditClassroomButton
              options={options}
              initial={{
                id: classroom.id,
                name: classroom.name,
                description: classroom.description,
                schedule: classroom.schedule,
                levelId: classroom.levelId,
                teacherId: classroom.teacherId,
                memberCount: members.length,
              }}
            />
            <DeleteClassroomButton id={classroom.id} name={classroom.name} />
            <Button asChild variant="outline">
              <Link href={`/teaching/assignments?ai=${classroom.id}`}>
                <Sparkles /> Vocabulary with AI
              </Link>
            </Button>
            <AddMemberDialog classroomId={classroom.id} />
          </>
        }
      />

      <div className="kt-stagger mb-8 grid grid-cols-2 gap-3 sm:grid-cols-3">
        <StatCard label="Members" value={members.length} icon={Users} />
        <StatCard label="Average progress" value={avg} suffix="%" hint="of the 267-cell sheet" icon={TrendingUp} />
        <StatCard className="col-span-2 sm:col-span-1" label="Study time (30d)" value={formatMinutes(members.reduce((a, m) => a + m.minutes30, 0))} hint="all members" icon={Clock} />
      </div>

      {members.length === 0 ? (
        <EmptyState icon={Users} title="No members yet" description="Add learners to this class. They get access to the class level and see the class on their attendance sheet." />
      ) : (
        <section className="space-y-3">
          <div className="flex flex-wrap items-end justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold tracking-tight">Learner progress</h2>
              <p className="hidden text-xs text-muted-foreground sm:block">Open a learner to see their full dashboard and 267-cell sheet. Read-only: only learners change their own records.</p>
            </div>
          </div>
          <div className="kt-stagger grid gap-3 xl:grid-cols-2">
            {[...members]
              .sort((a, b) => b.overallPercent - a.overallPercent || a.name.localeCompare(b.name))
              .map((m) => (
                <MemberProgressCard
                  key={m.userId}
                  member={m}
                  href={`/classes/${classroom.id}/members/${m.userId}`}
                  actions={<MemberActions classroomId={classroom.id} userId={m.userId} name={m.name} />}
                />
              ))}
          </div>
        </section>
      )}
    </div>
  );
}
