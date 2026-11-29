"use client";

import Link from "next/link";
import { forwardRef, useState, useTransition } from "react";
import { ArrowRight, Eye, EyeOff, Lock, Mail } from "lucide-react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { z } from "zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Field } from "@/components/ui/misc";
import { cn } from "@/lib/utils";
import { changePasswordAction, forgotPasswordAction, loginAction, resetPasswordAction } from "@/features/auth/actions";

function FormError({ message }: { message?: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="animate-rise rounded-xl border border-destructive/25 bg-destructive/[0.06] px-3.5 py-2.5 text-[13px] text-destructive">
      {message}
    </p>
  );
}

/** Serif display heading; `accent` renders in italic after the title. */
function Heading({ title, accent, subtitle }: { title: string; accent?: string; subtitle: string }) {
  return (
    <div className="mb-9 space-y-3">
      <h1 className="font-display text-[44px] leading-[1.02] tracking-[-0.01em] sm:text-5xl">
        {title}
        {accent && <em className="text-muted-foreground"> {accent}</em>}
      </h1>
      <p className="text-[15px] text-muted-foreground">{subtitle}</p>
    </div>
  );
}

/** Input with a leading icon. */
const IconInput = forwardRef<HTMLInputElement, React.ComponentProps<typeof Input> & { icon: typeof Mail }>(({ icon: Icon, className, ...props }, ref) => (
  <div className="group relative">
    <Icon className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground/70 transition-colors group-focus-within:text-foreground" />
    <Input ref={ref} className={cn("h-11 pl-10", className)} {...props} />
  </div>
));
IconInput.displayName = "IconInput";

/** Password input with a show / hide toggle. */
const PasswordInput = forwardRef<HTMLInputElement, React.ComponentProps<typeof Input>>(({ className, ...props }, ref) => {
  const [visible, setVisible] = useState(false);
  return (
    <div className="group relative">
      <Lock className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-muted-foreground/70 transition-colors group-focus-within:text-foreground" />
      <Input ref={ref} type={visible ? "text" : "password"} className={cn("h-11 pl-10 pr-11", className)} {...props} />
      <button
        type="button"
        onClick={() => setVisible((v) => !v)}
        className="absolute right-1.5 top-1/2 flex size-8 -translate-y-1/2 cursor-pointer items-center justify-center rounded-full text-muted-foreground transition hover:bg-accent hover:text-foreground"
        aria-label={visible ? "Hide characters" : "Show characters"}
        aria-pressed={visible}
        tabIndex={-1}
      >
        {visible ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </div>
  );
});
PasswordInput.displayName = "PasswordInput";

function SubmitButton({ pending, children }: { pending: boolean; children: React.ReactNode }) {
  return (
    <Button type="submit" size="lg" className="group w-full" loading={pending}>
      {children}
      {!pending && <ArrowRight className="transition-transform duration-300 group-hover:translate-x-1" />}
    </Button>
  );
}

const loginSchema = z.object({ email: z.string().email("Enter a valid email"), password: z.string().min(1, "Enter your password") });

export function LoginForm({ next, notice }: { next?: string; notice?: string }) {
  const [pending, start] = useTransition();
  const [error, setError] = useState<string | null>(null);
  const form = useForm<z.infer<typeof loginSchema>>({ resolver: zodResolver(loginSchema), defaultValues: { email: "", password: "" } });
  const onSubmit = form.handleSubmit((values) =>
    start(async () => {
      setError(null);
      const res = await loginAction({ ...values, next });
      if (res && !res.ok) setError(res.error);
    }),
  );
  return (
    <>
      <div className="kt-stagger">
        <Heading title="Welcome" accent="back." subtitle="Sign in to continue your English journey." />
        {notice ? <p className="mb-5 rounded-xl border border-success/25 bg-success/[0.06] px-3.5 py-2.5 text-[13px] text-success">{notice}</p> : <span />}
        <form onSubmit={onSubmit} className="space-y-5" noValidate>
          <Field label="Email" htmlFor="email" error={form.formState.errors.email?.message}>
            <IconInput icon={Mail} id="email" type="email" autoComplete="email" placeholder="you@example.com" autoFocus {...form.register("email")} />
          </Field>
          <Field label="Password" htmlFor="password" error={form.formState.errors.password?.message}>
            <PasswordInput id="password" autoComplete="current-password" placeholder="••••••••" {...form.register("password")} />
          </Field>
          <div className="-mt-1 flex justify-end">
            <Link href="/forgot-password" className="kt-link text-[13px] text-muted-foreground transition-colors hover:text-foreground">
              Forgot password?
            </Link>
          </div>
          <FormError message={error} />
          <SubmitButton pending={pending}>Sign in</SubmitButton>
        </form>
        <div className="mt-10 flex items-start gap-3 border-t pt-6 text-[13px] text-muted-foreground">
          <span className="mt-1.5 size-1.5 shrink-0 rounded-full bg-foreground/40" />
          <p>Accounts are created by your teacher or an administrator. Ask them for your sign-in details.</p>
        </div>
      </div>
    </>
  );
}

export function ForgotPasswordForm() {
  const [pending, start] = useTransition();
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      <Heading title="Forgot your" accent="password?" subtitle="We'll email you a secure link to choose a new one." />
      {sent ? (
        <p className="animate-rise rounded-xl border border-success/25 bg-success/[0.06] px-3.5 py-3 text-sm text-success">{sent}</p>
      ) : (
        <form
          className="space-y-5"
          onSubmit={(ev) => {
            ev.preventDefault();
            start(async () => {
              setError(null);
              const res = await forgotPasswordAction({ email });
              if (res.ok) setSent(res.message ?? "Check your inbox.");
              else setError(res.error);
            });
          }}
        >
          <Field label="Email" htmlFor="email">
            <IconInput icon={Mail} id="email" type="email" placeholder="you@example.com" required value={email} onChange={(e) => setEmail(e.target.value)} />
          </Field>
          <FormError message={error} />
          <SubmitButton pending={pending}>Send reset link</SubmitButton>
        </form>
      )}
      <p className="mt-8 text-sm">
        <Link href="/login" className="kt-link text-muted-foreground transition-colors hover:text-foreground">
          ← Back to sign in
        </Link>
      </p>
    </>
  );
}

export function ResetPasswordForm({ token }: { token: string }) {
  const [pending, start] = useTransition();
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      <Heading title="Choose a new" accent="password." subtitle="You'll be signed out of other devices." />
      <form
        className="space-y-5"
        onSubmit={(ev) => {
          ev.preventDefault();
          if (password !== confirm) return setError("Passwords do not match.");
          start(async () => {
            setError(null);
            const res = await resetPasswordAction({ token, password });
            if (res && !res.ok) {
              setError(res.error);
              toast.error(res.error);
            }
          });
        }}
      >
        <Field label="New password" htmlFor="pw">
          <PasswordInput id="pw" autoComplete="new-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        <Field label="Confirm password" htmlFor="pw2">
          <PasswordInput id="pw2" autoComplete="new-password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        </Field>
        <FormError message={error} />
        <SubmitButton pending={pending}>Update password</SubmitButton>
      </form>
    </>
  );
}

/** Forced first sign-in password change for accounts created with a temporary password. */
export function ChangeTemporaryPasswordForm({ name }: { name: string }) {
  const [pending, start] = useTransition();
  const [current, setCurrent] = useState("");
  const [password, setPassword] = useState("");
  const [confirm, setConfirm] = useState("");
  const [error, setError] = useState<string | null>(null);
  return (
    <>
      <Heading title="Welcome," accent={`${name}.`} subtitle="Your account was created with a temporary password. Choose your own password to continue." />
      <form
        className="space-y-5"
        onSubmit={(ev) => {
          ev.preventDefault();
          if (password !== confirm) return setError("Passwords do not match.");
          start(async () => {
            setError(null);
            const res = await changePasswordAction({ current, next: password });
            if (res.ok) window.location.href = "/dashboard";
            else setError(res.error);
          });
        }}
      >
        <Field label="Temporary password" htmlFor="cur">
          <PasswordInput id="cur" autoComplete="current-password" required value={current} onChange={(e) => setCurrent(e.target.value)} />
        </Field>
        <Field label="New password" htmlFor="npw" hint="At least 8 characters, with a letter and a number.">
          <PasswordInput id="npw" autoComplete="new-password" required value={password} onChange={(e) => setPassword(e.target.value)} />
        </Field>
        <Field label="Confirm new password" htmlFor="npw2">
          <PasswordInput id="npw2" autoComplete="new-password" required value={confirm} onChange={(e) => setConfirm(e.target.value)} />
        </Field>
        <FormError message={error} />
        <SubmitButton pending={pending}>Save password</SubmitButton>
      </form>
    </>
  );
}
