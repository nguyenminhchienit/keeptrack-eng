"use client";

import { useRouter, useSearchParams, usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { Eye, GraduationCap, KeyRound, MoreHorizontal, School, Search, ShieldCheck, UserCheck, UserPlus, UserX } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field, NativeSelect } from "@/components/ui/misc";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { TempPasswordDialog } from "@/components/classes/class-dialogs";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/menus";
import { useAction } from "@/hooks/use-action";
import { createUserAccountAction, resetUserPasswordAction, setUserActiveAction, setUserRoleAction } from "@/features/admin/users-actions";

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

export function UserRowActions({ userId, isActive, role, isSelf }: { userId: string; isActive: boolean; role: string; isSelf: boolean }) {
  const router = useRouter();
  const { run } = useAction();
  const [temp, setTemp] = useState<{ email: string; tempPassword: string } | null>(null);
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
            </>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      <TempPasswordDialog value={temp} onClose={() => setTemp(null)} />
    </>
  );
}

export function UserAccountButtons({ userId, isActive, role, isSelf }: { userId: string; isActive: boolean; role: string; isSelf: boolean }) {
  const { pending, run } = useAction();
  const [temp, setTemp] = useState<{ email: string; tempPassword: string } | null>(null);
  if (isSelf) return <span className="text-xs text-muted-foreground">This is your account</span>;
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
      <Button variant={isActive ? "destructive" : "default"} size="sm" loading={pending} onClick={() => void run(() => setUserActiveAction(userId, !isActive))}>
        {isActive ? <UserX /> : <UserCheck />} {isActive ? "Deactivate" : "Activate"}
      </Button>
      <TempPasswordDialog value={temp} onClose={() => setTemp(null)} />
    </div>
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
