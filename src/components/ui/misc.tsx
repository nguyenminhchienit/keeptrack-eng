import * as React from "react";
import type { LucideIcon } from "lucide-react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";
import { CountUp } from "./count-up";

// ── Badge ──────────────────────────────────────────────────
const badgeVariants = cva("inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2.5 py-0.5 text-[11px] font-medium [&_svg]:size-3", {
  variants: {
    variant: {
      default: "bg-foreground/[0.06] text-foreground",
      secondary: "bg-secondary text-secondary-foreground",
      outline: "border text-muted-foreground",
      ink: "bg-foreground text-background",
      success: "bg-success/12 text-success",
      warning: "bg-warning/15 text-[oklch(0.5_0.12_70)] dark:text-warning",
      destructive: "bg-destructive/10 text-destructive",
      violet: "bg-violet/10 text-violet",
      sky: "bg-sky/12 text-sky",
    },
  },
  defaultVariants: { variant: "default" },
});
export type BadgeVariant = NonNullable<VariantProps<typeof badgeVariants>["variant"]>;
export interface BadgeProps extends React.HTMLAttributes<HTMLSpanElement>, VariantProps<typeof badgeVariants> {}
export function Badge({ className, variant, ...props }: BadgeProps) {
  return <span className={cn(badgeVariants({ variant }), className)} {...props} />;
}

// ── Skeleton ───────────────────────────────────────────────
export function Skeleton({ className, ...props }: React.HTMLAttributes<HTMLDivElement>) {
  return <div className={cn("kt-shimmer rounded-lg", className)} {...props} />;
}

// ── Field helpers ──────────────────────────────────────────
export function Field({
  label,
  htmlFor,
  error,
  hint,
  className,
  children,
}: {
  label: string;
  htmlFor?: string;
  error?: string;
  hint?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <div className={cn("flex flex-col gap-1.5", className)}>
      <label htmlFor={htmlFor} className="text-[13px] font-medium leading-none text-foreground/85">
        {label}
      </label>
      {children}
      {error ? <p className="text-xs text-destructive">{error}</p> : hint ? <p className="text-xs text-muted-foreground">{hint}</p> : null}
    </div>
  );
}

export { NativeSelect } from "./select";

// ── Empty state / page header ──────────────────────────────
export function EmptyState({
  icon: Icon,
  title,
  description,
  action,
  className,
}: {
  icon: LucideIcon;
  title: string;
  description?: string;
  action?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("kt-dots flex animate-rise flex-col items-center justify-center gap-3 rounded-2xl border border-dashed px-5 py-10 text-center sm:gap-4 sm:px-6 sm:py-16", className)}>
      <div className="flex size-12 animate-[kt-float_4s_ease-in-out_infinite] items-center justify-center rounded-2xl border bg-card shadow-soft">
        <Icon className="size-5" />
      </div>
      <div className="space-y-1.5">
        <p className="text-[15px] font-semibold tracking-tight">{title}</p>
        {description && <p className="mx-auto max-w-sm text-[13px] text-muted-foreground">{description}</p>}
      </div>
      {action}
    </div>
  );
}

export function PageHeader({ title, description, actions, eyebrow }: { title: string; description?: string; actions?: React.ReactNode; eyebrow?: React.ReactNode }) {
  return (
    <div className="mb-5 flex animate-rise flex-col gap-3 sm:mb-8 sm:flex-row sm:items-end sm:justify-between sm:gap-4">
      <div className="min-w-0 space-y-1.5 sm:space-y-2">
        {eyebrow}
        <h1 className="text-2xl font-semibold leading-[1.1] tracking-[-0.03em] sm:text-[34px]">{title}</h1>
        {description && <p className="hidden max-w-2xl text-[15px] text-muted-foreground sm:block">{description}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2 sm:shrink-0">{actions}</div>}
    </div>
  );
}

// ── Table ──────────────────────────────────────────────────
export function Table({ className, ...props }: React.HTMLAttributes<HTMLTableElement>) {
  return (
    <div className="relative w-full overflow-x-auto">
      <table className={cn("w-full caption-bottom text-sm", className)} {...props} />
    </div>
  );
}
export function THead(props: React.HTMLAttributes<HTMLTableSectionElement>) {
  return <thead className="[&_tr]:border-b [&_tr:hover]:bg-transparent" {...props} />;
}
export function TBody(props: React.HTMLAttributes<HTMLTableSectionElement>) {
  return <tbody className="[&_tr:last-child]:border-0" {...props} />;
}
export function TR({ className, ...props }: React.HTMLAttributes<HTMLTableRowElement>) {
  return <tr className={cn("border-b transition-colors duration-150 hover:bg-muted/50", className)} {...props} />;
}
export function TH({ className, ...props }: React.ThHTMLAttributes<HTMLTableCellElement>) {
  return <th className={cn("h-10 whitespace-nowrap px-3 text-left align-middle text-[11px] font-medium uppercase tracking-[0.08em] text-muted-foreground", className)} {...props} />;
}
export function TD({ className, ...props }: React.TdHTMLAttributes<HTMLTableCellElement>) {
  return <td className={cn("px-3 py-3 align-middle", className)} {...props} />;
}

// ── Stat card ──────────────────────────────────────────────
export function StatCard({
  label,
  value,
  hint,
  icon: Icon,
  suffix,
  className,
}: {
  label: string;
  value: React.ReactNode;
  hint?: React.ReactNode;
  icon: LucideIcon;
  /** Appended after a numeric value (e.g. "h", "%"). */
  suffix?: string;
  /** Kept for compatibility; the minimal theme renders every stat in ink. */
  accent?: "primary" | "violet" | "sky" | "success" | "warning";
  className?: string;
}) {
  return (
    <div className={cn("kt-lift group relative overflow-hidden rounded-2xl border bg-card p-3.5 shadow-soft sm:p-5", className)}>
      <div className="flex items-center justify-between gap-2">
        <p className="truncate text-xs text-muted-foreground sm:text-[13px]">{label}</p>
        <Icon className="size-4 text-muted-foreground/70 transition-transform duration-500 group-hover:-rotate-12 group-hover:scale-110 group-hover:text-foreground" />
      </div>
      <p className="mt-2.5 text-2xl font-semibold leading-none tracking-[-0.04em] sm:mt-4 sm:text-[32px]">
        {typeof value === "number" ? <CountUp value={value} suffix={suffix} /> : value}
      </p>
      {hint && <p className="mt-2 hidden text-xs text-muted-foreground sm:block">{hint}</p>}
    </div>
  );
}
