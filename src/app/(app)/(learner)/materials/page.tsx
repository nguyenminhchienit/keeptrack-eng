import { getLearningContext } from "@/lib/dal/context";
import { loadUserMaterials } from "@/features/materials/queries";
import { MaterialsView } from "@/components/materials/materials-view";

export const metadata = { title: "Learning Materials" };

export default async function MaterialsPage() {
  const ctx = await getLearningContext();
  const data = await loadUserMaterials(ctx);
  return <MaterialsView data={data} />;
}
