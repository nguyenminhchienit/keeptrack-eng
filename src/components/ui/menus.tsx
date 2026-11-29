"use client";
import * as React from "react";
import * as DM from "@radix-ui/react-dropdown-menu";
import * as CM from "@radix-ui/react-context-menu";
import { cn } from "@/lib/utils";

// ── Dropdown menu ──────────────────────────────────────────
export const DropdownMenu = DM.Root;
export const DropdownMenuTrigger = DM.Trigger;

export function DropdownMenuContent({ className, sideOffset = 6, ...props }: React.ComponentProps<typeof DM.Content>) {
  return (
    <DM.Portal>
      <DM.Content sideOffset={sideOffset} className={cn("kt-pop z-50 min-w-44 overflow-hidden rounded-2xl border bg-popover p-1.5 text-popover-foreground shadow-[0_16px_48px_-12px_rgb(0_0_0/0.25)]", className)} {...props} />
    </DM.Portal>
  );
}
const itemClass =
  "relative flex cursor-pointer select-none items-center gap-2 rounded-lg px-2 py-1.5 text-sm outline-none transition-colors focus:bg-accent data-[disabled]:pointer-events-none data-[disabled]:opacity-50 [&_svg]:size-4 [&_svg]:text-muted-foreground";
export function DropdownMenuItem({ className, destructive, ...props }: React.ComponentProps<typeof DM.Item> & { destructive?: boolean }) {
  return <DM.Item className={cn(itemClass, destructive && "text-destructive focus:bg-destructive/10 [&_svg]:text-destructive", className)} {...props} />;
}
export function DropdownMenuLabel({ className, ...props }: React.ComponentProps<typeof DM.Label>) {
  return <DM.Label className={cn("px-2 py-1.5 text-xs font-medium text-muted-foreground", className)} {...props} />;
}
export function DropdownMenuSeparator({ className, ...props }: React.ComponentProps<typeof DM.Separator>) {
  return <DM.Separator className={cn("-mx-1 my-1 h-px bg-border", className)} {...props} />;
}

// ── Context menu ───────────────────────────────────────────
export const ContextMenu = CM.Root;
export const ContextMenuTrigger = CM.Trigger;
export function ContextMenuContent({ className, ...props }: React.ComponentProps<typeof CM.Content>) {
  return (
    <CM.Portal>
      <CM.Content className={cn("kt-pop z-50 min-w-44 rounded-2xl border bg-popover p-1.5 shadow-[0_16px_48px_-12px_rgb(0_0_0/0.25)]", className)} {...props} />
    </CM.Portal>
  );
}
export function ContextMenuItem({ className, ...props }: React.ComponentProps<typeof CM.Item>) {
  return <CM.Item className={cn(itemClass, className)} {...props} />;
}
export function ContextMenuSeparator() {
  return <CM.Separator className="-mx-1 my-1 h-px bg-border" />;
}

// ── Select ─────────────────────────────────────────────────
export { Select, type SelectOption } from "./select";
