"use client";

import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Eye, GraduationCap, KeyRound, Mail, MoreHorizontal, School, Search, ShieldCheck, Trash2, UserCheck, UserPlus, UserX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field, NativeSelect } from "@/components/ui/misc";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { TempPasswordDialog } from "@/components/classes/class-dialogs";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/menus";
import { useAction } from "@/hooks/use-action";
import { createUserAccountAction, deleteUserAction, resetUserPasswordAction, setUserActiveAction, setUserRoleAction, updateUserEmailAction } from "@/features/admin/users-actions";

/** URL-driven filter bar shared by admin list pages. */
export function UrlFilters({ fields, searchPlaceholder }: { fields: { name: string; label: string; options: { value: string; label: string }[] }[]; searchPlaceholder?: string }) {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const [q, setQ] = useState(params.get("q") ?? "");
  const push = (key: string, value: string) => {
    const next = new URLSearchParams(params.toString());
    if (value) next.set(key, value);
    else next.delete(key);
    router.replace(`${pathname}?${next.toString()}`);
  };
  useEffect(() => {
    if (!searchPlaceholder) return;
    const t = setTimeout(() => {
      if ((params.get("q") ?? "") !== q) push("q", q);
    }, 300);
    return () => clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [q]);
  return (
    <div className="mb-4 flex flex-col gap-2 sm:flex-row sm:items-center">
      {searchPlaceholder && (
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-2.5 top-2.5 size-4 text-muted-foreground" />
          <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder={searchPlaceholder} className="pl-8" aria-label="Search" />
        </div>
      )}
      {fields.map((f) => (
        <NativeSelect key={f.name} value={params.get(f.name) ?? ""} onChange={(e) => push(f.name, e.target.value)} className="sm:w-44" aria-label={f.label}>
          {f.options.map((o) => (
            <option key={o.value} value={o.value}>
              {o.label}
            </option>
          ))}
        </NativeSelect>
      ))}
    </div>
  );
}

const ROLE_OPTIONS = [
  { value: "USER", label: "Learner", icon: GraduationCap },
  { value: "TEACHER", label: "Teacher", icon: School },
  { value: "ADMIN", label: "Administrator", icon: ShieldCheck },
] as const;

export function UserRowActions({ userId, email, isActive, role, isSelf }: { userId: string; email: string; isActive: boolean; role: string; isSelf: boolean }) {
  const router = useRouter();
  const { run } = useAction();
  const [temp, setTemp] = useState<{ email: string; tempPassword: string } | null>(null);
  const [dialog, setDialog] = useState<"email" | "delete" | null>(null);
  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon-sm" aria-label="User actions">
            <MoreHorizontal />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuItem onSelect={() => router.push(`/admin/users/${userId}`)}>
            <Eye /> View progress
          </DropdownMenuItem>
          <DropdownMenuItem onSelect={() => setDialog("email")}>
            <Mail /> Change email
          </DropdownMenuItem>
          {!isSelf && (
            <>
              <DropdownMenuSeparator />
              {ROLE_OPTIONS.filter((o) => o.value !== role).map((o) => (
                <DropdownMenuItem key={o.value} onSelect={() => void run(() => setUserRoleAction(userId, o.value))}>
                  <o.icon /> Make {o.label.toLowerCase()}
                </DropdownMenuItem>
              ))}
              <DropdownMenuItem onSelect={() => void run(() => resetUserPasswordAction(userId), { onSuccess: (d) => d && setTemp(d) })}>
                <KeyRound /> Reset password
              </DropdownMenuItem>
              <DropdownMenuSeparator />
              {isActive ? (
                <DropdownMenuItem destructive onSelect={() => void run(() => setUserActiveAction(userId, false))}>
                  <UserX /> Deactivate account
                </DropdownMenuItem>
              ) : (
                <DropdownMenuItem onSelect={() => void run(() => setUserActiveAction(userId, true))}>
                  <UserCheck /> Activate account
                </DropdownMenuItem>
              )}
              <DropdownMenuItem destructive onSelect={() => setDialog("delete")}>
                <Trash2 /> Delete account
              </DropdownMenuItem>
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      <TempPasswordDialog value={temp} onClose={() => setTemp(null)} />
      <ChangeEmailDialog open={dialog === "email"} userId={userId} email={email} onClose={() => setDialog(null)} />
      <DeleteUserDialog open={dialog === "delete"} userId={userId} email={email} onClose={() => setDialog(null)} />
    </>
  );
}

export function UserAccountButtons({ userId, email, isActive, role, isSelf }: { userId: string; email: string; isActive: boolean; role: string; isSelf: boolean }) {
  const router = useRouter();
  const { pending, run } = useAction();
  const [temp, setTemp] = useState<{ email: string; tempPassword: string } | null>(null);
  const [dialog, setDialog] = useState<"email" | "delete" | null>(null);
  const emailButton = (
    <Button variant="outline" size="sm" onClick={() => setDialog("email")}>
      <Mail /> Change email
    </Button>
  );
  const emailDialog = <ChangeEmailDialog open={dialog === "email"} userId={userId} email={email} onClose={() => setDialog(null)} />;
  if (isSelf)
    return (
      <div className="flex flex-wrap items-center gap-2">
        <span className="text-xs text-muted-foreground">This is your account</span>
        {emailButton}
        {emailDialog}
      </div>
    );
  return (
    <div className="flex flex-wrap items-center gap-2">
      <NativeSelect
        aria-label="Role"
        className="h-8 w-40"
        value={role}
        disabled={pending}
        onChange={(e) => void run(() => setUserRoleAction(userId, e.target.value as "USER" | "TEACHER" | "ADMIN"))}
      >
        {ROLE_OPTIONS.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </NativeSelect>
      <Button variant="outline" size="sm" loading={pending} onClick={() => void run(() => resetUserPasswordAction(userId), { onSuccess: (d) => d && setTemp(d) })}>
        <KeyRound /> Reset password
      </Button>
      {emailButton}
      <Button variant={isActive ? "outline" : "default"} size="sm" loading={pending} onClick={() => void run(() => setUserActiveAction(userId, !isActive))}>
        {isActive ? <UserX /> : <UserCheck />} {isActive ? "Deactivate" : "Activate"}
      </Button>
      <Button variant="destructive" size="sm" onClick={() => setDialog("delete")}>
        <Trash2 /> Delete
      </Button>
      <TempPasswordDialog value={temp} onClose={() => setTemp(null)} />
      {emailDialog}
      <DeleteUserDialog open={dialog === "delete"} userId={userId} email={email} onClose={() => setDialog(null)} onDeleted={() => router.push("/admin/users")} />
    </div>
  );
}

function ChangeEmailDialog({ open, userId, email, onClose }: { open: boolean; userId: string; email: string; onClose: () => void }) {
  const { pending, run } = useAction();
  const [value, setValue] = useState(email);
  useEffect(() => {
    if (open) setValue(email);
  }, [open, email]);
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Change email</DialogTitle>
          <DialogDescription>The person signs in with the new email from now on. Links already sent to {email} stop working.</DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            void run(() => updateUserEmailAction(userId, value), { onSuccess: onClose });
          }}
        >
          <Field label="New email" htmlFor={`email-${userId}`}>
            <Input id={`email-${userId}`} type="email" value={value} onChange={(e) => setValue(e.target.value)} required autoFocus />
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" loading={pending} disabled={!value.trim() || value.trim().toLowerCase() === email}>
              Save email
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

function DeleteUserDialog({ open, userId, email, onClose, onDeleted }: { open: boolean; userId: string; email: string; onClose: () => void; onDeleted?: () => void }) {
  const { pending, run } = useAction();
  const [typed, setTyped] = useState("");
  useEffect(() => {
    if (open) setTyped("");
  }, [open]);
  const matches = typed.trim().toLowerCase() === email;
  return (
    <Dialog open={open} onOpenChange={(o) => !o && onClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle>Delete this account?</DialogTitle>
          <DialogDescription>
            This permanently deletes {email} and all of their data: levels, Keep-Track Sheets, study history, homework, books and vocabulary. It cannot be undone. To keep the data, deactivate the account instead.
          </DialogDescription>
        </DialogHeader>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault();
            if (!matches) return;
            void run(() => deleteUserAction(userId, typed), {
              onSuccess: () => {
                onClose();
                onDeleted?.();
              },
            });
          }}
        >
          <Field label={`Type ${email} to confirm`} htmlFor={`del-${userId}`}>
            <Input id={`del-${userId}`} value={typed} onChange={(e) => setTyped(e.target.value)} autoComplete="off" autoFocus />
          </Field>
          <DialogFooter>
            <Button type="button" variant="outline" onClick={onClose}>
              Cancel
            </Button>
            <Button type="submit" variant="destructive" loading={pending} disabled={!matches}>
              <Trash2 /> Delete permanently
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}

/** Admins create accounts for any role (self-registration is disabled). */
export function CreateUserButton() {
  const [open, setOpen] = useState(false);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"USER" | "TEACHER" | "ADMIN">("TEACHER");
  const [temp, setTemp] = useState<{ email: string; tempPassword: string } | null>(null);
  const { pending, run } = useAction();
  return (
    <>
      <Button onClick={() => setOpen(true)}>
        <UserPlus /> Create account
      </Button>
      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Create account</DialogTitle>
            <DialogDescription>A temporary password is generated and must be changed at first sign-in. Teachers can also create learner accounts from their classes.</DialogDescription>
          </DialogHeader>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              e.preventDefault();
              void run(() => createUserAccountAction({ fullName, email, role }), {
                onSuccess: (d) => {
                  setOpen(false);
                  setFullName("");
                  setEmail("");
                  if (d) setTemp(d);
                },
              });
            }}
          >
            <Field label="Full name" htmlFor="u-name">
              <Input id="u-name" value={fullName} onChange={(e) => setFullName(e.target.value)} required maxLength={80} />
            </Field>
            <Field label="Email" htmlFor="u-email">
              <Input id="u-email" type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
            </Field>
            <Field label="Role" htmlFor="u-role">
              <NativeSelect id="u-role" value={role} onChange={(e) => setRole(e.target.value as "USER" | "TEACHER" | "ADMIN")}>
                {ROLE_OPTIONS.map((o) => (
                  <option key={o.value} value={o.value}>
                    {o.label}
                  </option>
                ))}
              </NativeSelect>
            </Field>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={() => setOpen(false)}>
                Cancel
              </Button>
              <Button type="submit" loading={pending}>
                Create account
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>
      <TempPasswordDialog value={temp} onClose={() => setTemp(null)} />
    </>
  );
}
