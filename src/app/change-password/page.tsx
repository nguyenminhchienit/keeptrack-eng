import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth/session";
import { Logo } from "@/components/layout/logo";
import { ChangeTemporaryPasswordForm } from "@/components/auth/auth-forms";

export const metadata = { title: "Choose your password" };

export default async function ChangePasswordPage() {
  const user = await getSessionUser();
  if (!user) redirect("/login");
  if (!user.mustChangePassword) redirect("/dashboard");
  return (
    <div className="kt-dots flex min-h-dvh flex-col px-6 py-7 sm:px-12">
      <Logo />
      <div className="flex flex-1 items-center justify-center py-10">
        <div className="w-full max-w-[380px] animate-rise">
          <ChangeTemporaryPasswordForm name={(user.profile?.fullName ?? "there").split(" ")[0]!} />
        </div>
      </div>
    </div>
  );
}
