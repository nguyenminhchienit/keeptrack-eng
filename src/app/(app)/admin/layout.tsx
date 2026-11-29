import { requireAdmin } from "@/lib/dal/context";

// Server-side guard for the whole admin workspace. Every admin action re-checks with requireAdminAction().
export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  await requireAdmin();
  return <>{children}</>;
}
