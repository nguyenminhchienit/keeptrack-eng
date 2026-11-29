import { requireTeacher } from "@/lib/dal/context";

// Teachers and administrators only. Every classroom action re-checks this on the server.
export default async function ClassesLayout({ children }: { children: React.ReactNode }) {
  await requireTeacher();
  return children;
}
