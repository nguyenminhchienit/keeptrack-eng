import { requireAdmin } from "@/lib/dal/context";
import { loadManagedMaterials } from "@/features/materials/manage";
import { PageHeader } from "@/components/ui/misc";
import { MaterialsManager } from "@/components/materials/materials-manager";

export const metadata = { title: "Learning Materials" };

export default async function AdminMaterialsPage() {
  const user = await requireAdmin();
  const { rows, classes } = await loadManagedMaterials(user);
  return (
    <div>
      <PageHeader title="Learning Materials" description="Every material teachers have shared. Hide or remove anything that shouldn't be there." />
      <MaterialsManager rows={rows} classes={classes} mode="admin" />
    </div>
  );
}
