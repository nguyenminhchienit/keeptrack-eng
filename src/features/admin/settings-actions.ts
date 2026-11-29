"use server";

import { revalidatePath } from "next/cache";
import { z } from "zod";
import { db } from "@/lib/db";
import { runAction } from "@/lib/action";
import { audit, requireAdminAction } from "@/lib/dal/context";

export async function saveRegistrationSettingsAction(input: { requireEmailVerification: boolean }) {
  return runAction(async () => {
    const admin = await requireAdminAction();
    const data = z.object({ requireEmailVerification: z.boolean() }).parse(input);
    await db.systemSetting.upsert({
      where: { key: "registration" },
      create: { key: "registration", value: JSON.stringify(data) },
      update: { value: JSON.stringify(data) },
    });
    await audit(admin.id, "settings.registration", "SystemSetting", "registration", data);
    revalidatePath("/admin/settings");
  }, "Settings saved.");
}
