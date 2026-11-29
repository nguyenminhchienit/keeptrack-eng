"use client";

import { useTransition } from "react";
import { toast } from "sonner";
import { MailWarning } from "lucide-react";
import { resendVerificationAction } from "@/features/auth/actions";

export function VerifyEmailBanner() {
  const [pending, start] = useTransition();
  return (
    <div className="no-print flex flex-wrap items-center gap-2 border-b bg-warning/10 px-4 py-2 text-xs sm:px-6">
      <MailWarning className="size-4 text-[oklch(0.55_0.13_70)] dark:text-warning" />
      <span>Please verify your email address to secure your account.</span>
      <button
        disabled={pending}
        className="cursor-pointer font-medium text-primary hover:underline disabled:opacity-50"
        onClick={() =>
          start(async () => {
            const res = await resendVerificationAction();
            if (res.ok) toast.success(res.message);
            else toast.error(res.error);
          })
        }
      >
        Resend verification email
      </button>
    </div>
  );
}
