import { redirect } from "next/navigation";
import { getSessionUser } from "@/lib/auth/session";
import { Logo } from "@/components/layout/logo";
import { RuleCarousel, SheetWave } from "@/components/auth/auth-showcase";

export default async function AuthLayout({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser();
  if (user) redirect("/dashboard");
  return (
    <div className="grid min-h-dvh bg-background lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
      {/* Form side */}
      <div className="relative flex flex-col px-6 py-7 sm:px-12">
        <div className="animate-fade">
          <Logo />
        </div>
        <div className="flex flex-1 items-center justify-center py-10">
          <div className="w-full max-w-[380px]">
            <div
              className="mb-10 animate-rise rounded-2xl bg-[oklch(0.17_0.004_270)] p-4 text-white lg:hidden"
              style={{ ["--auth-cell" as string]: "oklch(1 0 0 / 0.08)", ["--auth-ink" as string]: "oklch(0.97 0 0)" }}
            >
              <SheetWave showLegend={false} columns={30} />
              <p className="mt-3 text-[11px] uppercase tracking-[0.18em] text-white/50">267 cells · 5 rules · one habit</p>
            </div>
            {children}
          </div>
        </div>
        <div className="flex items-center justify-between text-xs text-muted-foreground">
          <span>© {new Date().getFullYear()} KeepTrack English</span>
          <span className="hidden sm:inline">Build the habit. Track your progress.</span>
        </div>
      </div>

      {/* Showcase side */}
      <div
        className="relative m-3 hidden overflow-hidden rounded-[28px] bg-[oklch(0.17_0.004_270)] text-white lg:flex lg:flex-col"
        style={{ ["--auth-cell" as string]: "oklch(1 0 0 / 0.07)", ["--auth-ink" as string]: "oklch(0.97 0 0)" }}
      >
        <div className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_top_right,oklch(1_0_0/0.10),transparent_55%)]" />
        <div className="pointer-events-none absolute inset-0 opacity-[0.35] [background-image:radial-gradient(oklch(1_0_0/0.08)_1px,transparent_1px)] [background-size:22px_22px]" />
        <div className="relative flex flex-1 flex-col justify-between gap-8 p-10 xl:p-12">
          <div className="animate-rise">
            <p className="text-[11px] font-medium uppercase tracking-[0.22em] text-white/50">My Keep-Track Sheet</p>
            <h2 className="mt-5 font-display text-[44px] leading-[1.02] tracking-[-0.01em] xl:text-[54px]">
              Build the habit.
              <br />
              Track your progress.
              <br />
              <em className="text-white/60">Master English.</em>
            </h2>
          </div>
          <div className="animate-rise rounded-2xl border border-white/10 bg-white/[0.03] p-6 backdrop-blur-sm [animation-delay:150ms]">
            <SheetWave />
          </div>
          <div className="animate-rise [animation-delay:300ms]">
            <RuleCarousel />
          </div>
        </div>
      </div>
    </div>
  );
}
