"use client";

import { useRouter } from "next/navigation";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Copy, KeyRound, MoreHorizontal, Pencil, Plus, Trash2, UserMinus, UserPlus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input, Textarea } from "@/components/ui/input";
import { Field, NativeSelect } from "@/components/ui/misc";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/primitives";
import { ConfirmDialog, Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/menus";
import { useAction } from "@/hooks/use-action";
import {
  addExistingMemberAction,
  createClassroomAction,
  createMemberAccountAction,
  deleteClassroomAction,
  removeMemberAction,
  resetMemberPasswordAction,
  updateClassroomAction,
} from "@/features/classrooms/actions";

export interface ClassFormOptions {
  levels: { id: string; code: string; name: string }[];
  teachers: { id: string; name: string; role: string }[]; // empty for teachers (they own their classes)
}
export interface ClassroomValues {
  id: string;
  name: string;
  description: string | null;
  schedule: string | null;
  levelId: string;
  teacherId: string;
  memberCount: number;
}

// ── Create / edit class ─────────────────────────────────────
export function ClassroomFormDialog({ options, initial, trigger }: { options: ClassFormOptions; initial?: ClassroomValues; trigger: React.ReactNode }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const { pending, run } = useAction();
  const [name, setName] = useState("");
  const [levelId, setLevelId] = useState("");
  const [schedule, setSchedule] = useState("");
  const [description, setDescription] = useState("");
  const [teacherId, setTeacherId] = useState("");
  useEffect(() => {
    if (!open) return;
    setName(initial?.name ?? "");
    setLevelId(initial?.levelId ?? options.levels[0]?.id ?? "");
    setSchedule(initial?.schedule ?? "");
    setDescription(initial?.description ?? "");
    setTeacherId(initial?.teacherId ?? "");
  }, [open, initial, options.levels]);
  const levelLocked = !!initial && initial.memberCount > 0;
  return (
    <>
      <span onClick={() => setOpen(true)}>{trigger}</span>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>{initial ? "Edit class" : "New class"}</DialogTitle>
            <DialogDescription>Learners you add get access to the class level and see this class on their attendance sheet.</DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              const payload = { name, levelId, schedule, description, teacherId: teacherId || null };
              if (initial) void run(() => updateClassroomAction(initial.id, payload), { onSuccess: () => setOpen(false) });
              else
                void run(() => createClassroomAction(payload), {
                  onSuccess: (id) => {
                    setOpen(false);
                    if (id) router.push(`/classes/${id}`);
                  },
                });
            }}
          >
            <Field label="Class name" htmlFor="cls-name">
              <Input id="cls-name" value={name} onChange={(e) => setName(e.target.value)} required maxLength={80} placeholder="e.g. A2 Evening Class" />
            </Field>
            <div className="grid gap-4 sm:grid-cols-2">
              <Field label="Level" htmlFor="cls-level" hint={levelLocked ? "Locked because the class has members." : undefined}>
                <NativeSelect id="cls-level" value={levelId} onChange={(e) => setLevelId(e.target.value)} disabled={levelLocked} required>
                  {options.levels.map((l) => (
                    <option key={l.id} value={l.id}>
                      {l.code} — {l.name}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
              <Field label="Schedule" htmlFor="cls-schedule">
                <Input id="cls-schedule" value={schedule} onChange={(e) => setSchedule(e.target.value)} maxLength={120} placeholder="Tue & Thu 19:00" />
              </Field>
            </div>
            {options.teachers.length > 0 && (
              <Field label="Teacher" htmlFor="cls-teacher">
                <NativeSelect id="cls-teacher" value={teacherId} onChange={(e) => setTeacherId(e.target.value)}>
                  <option value="">{initial ? "Keep current teacher" : "Me"}</option>
                  {options.teachers.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.name} {t.role === "ADMIN" ? "(admin)" : ""}
                    </option>
                  ))}
                </NativeSelect>
              </Field>
            )}
            <Field label="Description" htmlFor="cls-desc">
              <Textarea id="cls-desc" value={description} onChange={(e) => setDescription(e.target.value)} maxLength={500} className="min-h-16" />
            </Field>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" loading={pending} disabled={!options.levels.length}>
                {initial ? "Save" : "Create class"}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
    </>
  );
}

export function DeleteClassroomButton({ id, name }: { id: string; name: string }) {
  const router = useRouter();
  const { run } = useAction();
  return (
    <ConfirmDialog
      trigger={
        <Button variant="outline" size="sm" className="text-destructive hover:text-destructive">
          <Trash2 /> Delete class
        </Button>
      }
      title={`Delete "${name}"?`}
      description="Members are removed from the class. Their accounts, level access, attendance records and all learning progress are kept."
      confirmLabel="Delete class"
      onConfirm={async () => {
        const res = await run(() => deleteClassroomAction(id));
        if (res.ok) router.push("/classes");
      }}
    />
  );
}

// ── Temporary password display ──────────────────────────────
export function TempPasswordDialog({ value, onClose }: { value: { email: string; tempPassword: string } | null; onClose: () => void }) {
  const copy = async () => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(`Email: ${value.email}\nTemporary password: ${value.tempPassword}`);
      toast.success("Copied");
    } catch {
      toast.error("Copy failed — select the text manually.");
    }
  };
  return (
    <Dialog open={!!value} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Sign-in details</DialogTitle>
          <DialogDescription>Share these with the account owner. The password is shown only once; they must change it at first sign-in.</DialogDescription>
        </DialogHeader>
        {value && (
          <div className="space-y-2 rounded-lg border bg-muted/40 p-3 font-mono text-sm">
            <p>
              <span className="text-muted-foreground">Email: </span>
              <span data-testid="temp-email">{value.email}</span>
            </p>
            <p>
              <span className="text-muted-foreground">Password: </span>
              <span data-testid="temp-password" className="select-all font-semibold">
                {value.tempPassword}
              </span>
            </p>
          </div>
        )}
        <DialogFooter>
          <Button variant="outline" onClick={copy}>
            <Copy /> Copy
          </Button>
          <Button onClick={onClose}>Done</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

// ── Add member ──────────────────────────────────────────────
export function AddMemberDialog({ classroomId }: { classroomId: string }) {
  const [open, setOpen] = useState(false);
  const [tab, setTab] = useState("new");
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [existingEmail, setExistingEmail] = useState("");
  const [created, setCreated] = useState<{ email: string; tempPassword: string } | null>(null);
  const { pending, run } = useAction();
  const reset = () => {
    setFullName("");
    setEmail("");
    setExistingEmail("");
  };
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <UserPlus /> Add member
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Add a member</DialogTitle>
            <DialogDescription>Create an account for a new learner, or add someone who already has one.</DialogDescription>
          </DialogHeader>
          <Tabs value={tab} onValueChange={setTab}>
            <TabsList className="w-full">
              <TabsTrigger value="new" className="flex-1">
                New account
              </TabsTrigger>
              <TabsTrigger value="existing" className="flex-1">
                Existing account
              </TabsTrigger>
            </TabsList>
            <TabsContent value="new">
              <form
                className="space-y-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  void run(() => createMemberAccountAction(classroomId, { fullName, email }), {
                    onSuccess: (data) => {
                      setOpen(false);
                      reset();
                      if (data) setCreated(data);
                    },
                  });
                }}
              >
                <Field label="Full name" htmlFor="m-name">
                  <Input id="m-name" value={fullName} onChange={(e) => setFullName(e.target.value)} required maxLength={80} />
                </Field>
                <Field label="Email" htmlFor="m-email" hint="A temporary password is generated; the learner changes it at first sign-in.">
                  <Input id="m-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
                </Field>
                <DialogFooter>
                  <Button type="submit" loading={pending}>
                    <Plus /> Create account
                  </Button>
                </DialogFooter>
              </form>
            </TabsContent>
            <TabsContent value="existing">
              <form
                className="space-y-4"
                onSubmit={(e) => {
                  e.preventDefault();
                  void run(() => addExistingMemberAction(classroomId, existingEmail), {
                    onSuccess: () => {
                      setOpen(false);
                      reset();
                    },
                  });
                }}
              >
                <Field label="Learner's email" htmlFor="m-existing">
                  <Input id="m-existing" type="email" value={existingEmail} onChange={(e) => setExistingEmail(e.target.value)} required />
                </Field>
                <DialogFooter>
                  <Button type="submit" loading={pending}>
                    <UserPlus /> Add to class
                  </Button>
                </DialogFooter>
              </form>
            </TabsContent>
          </Tabs>
        </DialogContent>
      </Dialog>
      <TempPasswordDialog value={created} onClose={() => setCreated(null)} />
    </>
  );
}

// ── Member row actions ──────────────────────────────────────
export function MemberActions({ classroomId, userId, name }: { classroomId: string; userId: string; name: string }) {
  const { run } = useAction();
  const [temp, setTemp] = useState<{ email: string; tempPassword: string } | null>(null);
  const [confirmRemove, setConfirmRemove] = useState(false);
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label={`Actions for ${name}`}>
            <MoreHorizontal />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => void run(() => resetMemberPasswordAction(classroomId, userId), { onSuccess: (d) => d && setTemp(d) })}>
            <KeyRound /> Reset password
          </DropdownMenuItem>
          <DropdownMenuSeparator />
          <DropdownMenuItem destructive onSelect={() => setConfirmRemove(true)}>
            <UserMinus /> Remove from class
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      <Dialog open={confirmRemove} onOpenChange={setConfirmRemove}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Remove {name} from the class?</DialogTitle>
            <DialogDescription>Their account, level access and learning progress are kept. You can add them back later.</DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="outline" onClick={() => setConfirmRemove(false)}>
              Cancel
            </Button>
            <Button variant="destructive" onClick={() => void run(() => removeMemberAction(classroomId, userId), { onSuccess: () => setConfirmRemove(false) })}>
              Remove
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <TempPasswordDialog value={temp} onClose={() => setTemp(null)} />
    </>
  );
}

export function EditClassroomButton(props: { options: ClassFormOptions; initial: ClassroomValues }) {
  return (
    <ClassroomFormDialog
      {...props}
      trigger={
        <Button variant="outline" size="sm">
          <Pencil /> Edit
        </Button>
      }
    />
  );
}
