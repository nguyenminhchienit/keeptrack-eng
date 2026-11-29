import "server-only";
import { db } from "@/lib/db";
import { parseJson } from "@/lib/utils";

// Self-registration is permanently disabled; only the sign-in policy is configurable.
export interface RegistrationSettings {
  requireEmailVerification: boolean;
}

export async function getRegistrationSettings(): Promise<RegistrationSettings> {
  const row = await db.systemSetting.findUnique({ where: { key: "registration" } });
  const stored = parseJson<Partial<RegistrationSettings>>(row?.value, {});
  return { requireEmailVerification: stored.requireEmailVerification ?? false };
}
