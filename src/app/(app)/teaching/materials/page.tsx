import { requireTeacher } from "@/lib/dal/context";
import { loadManagedMaterials } from "@/features/materials/manage";
import { PageHeader } from "@/components/ui/misc";
import { MaterialsManager } from "@/components/materials/materials-manager";

export const metadata = { title: "Learning Materials" };

export default async function TeachingMaterialsPage() {
  const user = await requireTeacher();
  const { rows, classes } = await loadManagedMaterials(user);
  return (
    <div>
      <PageHeader title="Learning Materials" description="Share links, documents, audio and video with the learners in your classes." />
      <MaterialsManager rows={rows} classes={classes} mode="teacher" />
    </div>
  );
}
