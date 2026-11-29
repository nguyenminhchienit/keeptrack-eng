"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { ChevronsLeft, ChevronsRight, Menu, X } from "lucide-react";
import { isActivePath, navigationFor } from "@/config/navigation";
import { Logo } from "./logo";
import { Tooltip } from "@/components/ui/primitives";
import { cn } from "@/lib/utils";

function NavLinks({ role, collapsed, onNavigate }: { role: string; collapsed: boolean; onNavigate?: () => void }) {
  const pathname = usePathname();
  return (
    <nav className="flex flex-col gap-6" aria-label="Main navigation">
      {navigationFor(role).map((group) => (
        <div key={group.label} className="flex flex-col gap-0.5">
          {collapsed ? (
            <div className="mx-auto mb-1 h-px w-6 bg-border" />
          ) : (
            <p className="mb-1.5 px-3 text-[11px] font-medium text-muted-foreground/70">{group.label}</p>
          )}
          {group.items.map((item) => {
            const active = isActivePath(pathname, item.href);
            const Icon = item.icon;
            return (
              <Tooltip key={item.href} content={item.label} side="right" disabled={!collapsed}>
                <Link
                  href={item.href}
                  onClick={onNavigate}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "group relative flex h-9 items-center gap-3 rounded-xl px-3 text-[13.5px] text-muted-foreground transition-colors duration-200 hover:text-foreground",
                    !active && "hover:bg-foreground/[0.035]",
                    active && "font-medium text-foreground",
                    collapsed && "justify-center px-0",
                  )}
                >
                  {active && (
                    <motion.span
                      layoutId={onNavigate ? "nav-active-mobile" : "nav-active"}
                      className="absolute inset-0 rounded-xl border bg-card shadow-soft"
                      transition={{ type: "spring", stiffness: 420, damping: 34 }}
                    />
                  )}
                  <Icon className={cn("relative size-[17px] shrink-0 transition-transform duration-300 group-hover:scale-110", active && "text-foreground")} strokeWidth={active ? 2.2 : 1.8} />
                  {!collapsed && <span className="relative truncate">{item.label}</span>}
                </Link>
              </Tooltip>
            );
          })}
        </div>
      ))}
    </nav>
  );
}

export function Sidebar({ role }: { role: string }) {
  const [collapsed, setCollapsed] = useState(false);
  useEffect(() => {
    try {
      setCollapsed(localStorage.getItem("kt-sidebar") === "1");
    } catch {}
  }, []);
  const toggle = () => {
    setCollapsed((c) => {
      try {
        localStorage.setItem("kt-sidebar", c ? "0" : "1");
      } catch {}
      return !c;
    });
  };
  return (
    <motion.aside
      animate={{ width: collapsed ? 64 : 248 }}
      transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
      className="sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-border/70 bg-sidebar lg:flex"
    >
      <div className={cn("flex h-16 items-center px-5", collapsed && "justify-center px-0")}>
        <Logo collapsed={collapsed} />
      </div>
      <div className={cn("flex-1 overflow-y-auto px-3 pb-4 pt-2", collapsed && "px-2")}>
        <NavLinks role={role} collapsed={collapsed} />
      </div>
      <button
        onClick={toggle}
        className="m-3 flex h-9 cursor-pointer items-center justify-center gap-2 rounded-xl text-xs text-muted-foreground transition hover:bg-foreground/[0.04] hover:text-foreground"
        aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
      >
        {collapsed ? <ChevronsRight className="size-4" /> : (
          <>
            <ChevronsLeft className="size-4" /> Collapse
          </>
        )}
      </button>
    </motion.aside>
  );
}

export function MobileNav({ role }: { role: string }) {
  const [open, setOpen] = useState(false);
  const pathname = usePathname();
  const [mounted, setMounted] = useState(false);
  useEffect(() => setMounted(true), []);
  useEffect(() => setOpen(false), [pathname]);
  // Lock page scroll and close on Escape while the drawer is open.
  useEffect(() => {
    if (!open) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setOpen(false);
    window.addEventListener("keydown", onKey);
    return () => {
      document.body.style.overflow = prev;
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);
  // Rendered into <body>: the header uses backdrop-blur, which would otherwise
  // become the containing block for these `fixed` layers and clip them to 64px.
  const drawer = (
    <AnimatePresence>
      {open && (
        <>
          <motion.div
            className="fixed inset-0 z-50 bg-black/30 backdrop-blur-sm lg:hidden"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            onClick={() => setOpen(false)}
          />
          <motion.div
            className="fixed inset-y-2 left-2 z-50 flex w-[280px] max-w-[calc(100vw-3rem)] flex-col overflow-hidden rounded-3xl border bg-sidebar shadow-2xl lg:hidden"
            initial={{ x: "-110%" }}
            animate={{ x: 0 }}
            exit={{ x: "-110%" }}
            transition={{ type: "spring", stiffness: 380, damping: 38 }}
            role="dialog"
            aria-modal="true"
            aria-label="Navigation"
          >
            <div className="flex h-14 items-center justify-between px-4">
              <Logo />
              <button className="flex size-8 cursor-pointer items-center justify-center rounded-lg hover:bg-accent" onClick={() => setOpen(false)} aria-label="Close navigation">
                <X className="size-4" />
              </button>
            </div>
            <div className="flex-1 overflow-y-auto overscroll-contain px-3 pb-6 pt-2">
              <NavLinks role={role} collapsed={false} onNavigate={() => setOpen(false)} />
            </div>
          </motion.div>
        </>
      )}
    </AnimatePresence>
  );
  return (
    <>
      <button
        className="flex size-9 cursor-pointer items-center justify-center rounded-full hover:bg-accent lg:hidden"
        onClick={() => setOpen(true)}
        aria-label="Open navigation"
      >
        <Menu className="size-5" />
      </button>
      {mounted && createPortal(drawer, document.body)}
    </>
  );
}
