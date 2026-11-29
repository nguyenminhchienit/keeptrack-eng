import type { BadgeVariant } from "@/components/ui/misc";

/** Badge variant for a level status. Plain module so both server and client components can use it. */
export function statusVariant(status: string): BadgeVariant {
  return status === "ACTIVE" ? "success" : status === "ARCHIVED" ? "outline" : "secondary";
}
