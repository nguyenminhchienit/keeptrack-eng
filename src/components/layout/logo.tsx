import Link from "next/link";
import { cn } from "@/lib/utils";

export function LogoMark({ className }: { className?: string }) {
  return (
    <span className={cn("flex size-8 items-center justify-center rounded-[10px] bg-foreground text-background transition-transform duration-500 ease-[cubic-bezier(0.34,1.56,0.64,1)] group-hover:-rotate-6 group-hover:scale-105", className)}>
      <svg viewBox="0 0 24 24" className="size-4" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden>
        <rect x="3" y="3" width="7" height="7" rx="1.5" />
        <rect x="14" y="3" width="7" height="7" rx="1.5" opacity="0.55" />
        <rect x="3" y="14" width="7" height="7" rx="1.5" opacity="0.55" />
        <path d="m14.5 17.5 2 2 4-4.5" />
      </svg>
    </span>
  );
}

export function Logo({ collapsed, href = "/" }: { collapsed?: boolean; href?: string }) {
  return (
    <Link href={href} className="group flex items-center gap-2.5">
      <LogoMark />
      {!collapsed && (
        <span className="leading-tight">
          <span className="block text-[15px] font-semibold tracking-[-0.02em]">KeepTrack</span>
          <span className="block font-display text-[13px] italic text-muted-foreground">English</span>
        </span>
      )}
    </Link>
  );
}
