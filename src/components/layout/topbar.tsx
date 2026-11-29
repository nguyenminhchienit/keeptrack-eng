"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { useTheme } from "next-themes";
import { toast } from "sonner";
import { Bell, Check, ChevronDown, GraduationCap, LogOut, Monitor, Moon, Settings, Sun, User } from "lucide-react";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuLabel, DropdownMenuSeparator, DropdownMenuTrigger } from "@/components/ui/menus";
import { Avatar } from "@/components/ui/primitives";
import { Badge } from "@/components/ui/misc";
import { switchLevelAction } from "@/features/levels/actions";
import { logoutAction } from "@/features/auth/actions";
import { setThemePreferenceAction } from "@/features/settings/actions";
import { cn } from "@/lib/utils";

export interface LevelOption {
  enrollmentId: string;
  code: string;
  name: string;
  status: string;
}

export function LevelSwitcher({ levels, currentId }: { levels: LevelOption[]; currentId: string | null }) {
  const router = useRouter();
  const [pending, start] = useTransition();
  const current = levels.find((l) => l.enrollmentId === currentId);
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button
          className={cn(
            "flex h-9 cursor-pointer items-center gap-2 rounded-full border bg-card pl-1.5 pr-3 text-sm shadow-soft transition hover:border-foreground/25",
            pending && "opacity-60",
          )}
          aria-label="Switch English level"
        >
          <span className="flex size-6 items-center justify-center rounded-full bg-foreground text-background">
            <GraduationCap className="size-3.5" />
          </span>
          <span className="hidden text-xs text-muted-foreground sm:inline">Level</span>
          <span className="font-semibold">{current?.name ?? "None"}</span>
          <ChevronDown className="size-3.5 opacity-50" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-60">
        <DropdownMenuLabel>Your levels</DropdownMenuLabel>
        {levels.length === 0 && <p className="px-2 py-2 text-xs text-muted-foreground">No enrolled levels yet.</p>}
        {levels.map((l) => (
          <DropdownMenuItem
            key={l.enrollmentId}
            onSelect={() =>
              l.enrollmentId !== currentId &&
              start(async () => {
                const res = await switchLevelAction(l.enrollmentId);
                if (res.ok) {
                  toast.success(`Switched to ${res.data}`);
                  router.refresh();
                } else toast.error(res.error);
              })
            }
          >
            <span className="flex size-6 items-center justify-center rounded-full bg-foreground/[0.07] text-[10px] font-bold">{l.code}</span>
            <span className="flex-1 truncate">{l.name}</span>
            {l.status === "COMPLETED" && <Badge variant="success">Done</Badge>}
            {l.enrollmentId === currentId && <Check className="size-4" />}
          </DropdownMenuItem>
        ))}
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/levels">
            <GraduationCap /> Manage my levels
          </Link>
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function ThemeToggle() {
  const { theme, setTheme } = useTheme();
  const options = [
    { value: "light", label: "Light", icon: Sun },
    { value: "dark", label: "Dark", icon: Moon },
    { value: "system", label: "System", icon: Monitor },
  ];
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button className="group flex size-9 cursor-pointer items-center justify-center rounded-full hover:bg-accent" aria-label="Change theme">
          <Sun className="size-4 transition-transform duration-500 group-hover:rotate-45 dark:hidden" />
          <Moon className="hidden size-4 transition-transform duration-500 group-hover:-rotate-12 dark:block" />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        {options.map((o) => (
          <DropdownMenuItem
            key={o.value}
            onSelect={() => {
              setTheme(o.value);
              void setThemePreferenceAction(o.value as "light" | "dark" | "system");
            }}
          >
            <o.icon /> {o.label}
            {theme === o.value && <Check className="ml-auto size-4" />}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  );
}

export function NotificationBell({ unread }: { unread: number }) {
  return (
    <Link href="/notifications" className="group relative flex size-9 items-center justify-center rounded-full hover:bg-accent" aria-label={`Notifications (${unread} unread)`}>
      <Bell className="size-4 origin-top group-hover:animate-[kt-ring_0.6s_ease-in-out]" />
      {unread > 0 && (
        <span className="absolute right-0.5 top-0.5 flex h-4 min-w-4 animate-[kt-pop-in_0.3s_ease-out] items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-semibold text-white ring-2 ring-background">
          {unread > 9 ? "9+" : unread}
        </span>
      )}
    </Link>
  );
}

export function UserMenu({ name, email, avatarUrl, role }: { name: string; email: string; avatarUrl?: string | null; role: string }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <button className="flex cursor-pointer items-center gap-2 rounded-full p-0.5 ring-offset-2 ring-offset-background transition hover:ring-2 hover:ring-border" aria-label="Account menu">
          <Avatar name={name} src={avatarUrl} />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-60">
        <div className="px-2 py-2">
          <p className="truncate text-sm font-medium">{name}</p>
          <p className="truncate text-xs text-muted-foreground">{email}</p>
          {role === "ADMIN" && <Badge variant="violet" className="mt-1.5">Administrator</Badge>}
          {role === "TEACHER" && <Badge variant="sky" className="mt-1.5">Teacher</Badge>}
        </div>
        <DropdownMenuSeparator />
        <DropdownMenuItem asChild>
          <Link href="/settings">
            <User /> Profile
          </Link>
        </DropdownMenuItem>
        <DropdownMenuItem asChild>
          <Link href="/settings?tab=preferences">
            <Settings /> Settings
          </Link>
        </DropdownMenuItem>
        <DropdownMenuSeparator />
        <DropdownMenuItem destructive onSelect={() => void logoutAction()}>
          <LogOut /> Sign out
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
