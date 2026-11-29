import { LoginForm } from "@/components/auth/auth-forms";

export const metadata = { title: "Sign in" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string; reset?: string; verified?: string }> }) {
  const sp = await searchParams;
  const notice = sp.reset ? "Password updated. Sign in with your new password." : sp.verified ? "Email verified. You can sign in now." : undefined;
  return <LoginForm next={sp.next} notice={notice} />;
}
