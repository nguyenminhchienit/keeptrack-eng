import Link from "next/link";
import { CheckCircle2, XCircle } from "lucide-react";
import { verifyEmailToken } from "@/features/auth/actions";
import { getSessionUser } from "@/lib/auth/session";
import { Logo } from "@/components/layout/logo";

export const metadata = { title: "Verify email" };

// Lives outside the (auth) group so signed-in users can verify too.
export default async function VerifyEmailPage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams;
  const ok = token ? await verifyEmailToken(token) : false;
  const user = await getSessionUser();
  return (
    <div className="kt-dots flex min-h-dvh flex-col items-center justify-center gap-8 px-5">
      <Logo />
      <div className="w-full max-w-sm animate-rise rounded-3xl border bg-card p-8 text-center shadow-soft">
        {ok ? <CheckCircle2 className="mx-auto size-10 text-success" /> : <XCircle className="mx-auto size-10 text-destructive" />}
        <h1 className="mt-4 font-display text-3xl">{ok ? "Email verified" : "Verification failed"}</h1>
        <p className="mt-1 text-sm text-muted-foreground">{ok ? "Thanks! Your email address is confirmed." : "This link is invalid, expired, or was already used."}</p>
        <Link href={user ? "/dashboard" : "/login?verified=1"} className="kt-link mt-6 inline-block text-sm font-medium">
          {user ? "Go to dashboard" : "Sign in"}
        </Link>
      </div>
    </div>
  );
}
