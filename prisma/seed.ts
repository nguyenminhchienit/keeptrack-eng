import { createPrismaClient } from "../src/lib/prisma-factory";
import bcrypt from "bcryptjs";
import { ORIGINAL_SHEET_SECTIONS, generateCells } from "../src/lib/templates/cells";
import { ORIGINAL_RULES } from "../src/lib/constants";

const prisma = createPrismaClient();

async function seedOriginalTemplate() {
  const existing = await prisma.levelTemplate.findFirst({
    where: { name: "Original Keep-Track Sheet" },
    include: { versions: { where: { status: "PUBLISHED" }, orderBy: { version: "desc" }, take: 1 } },
  });
  if (existing?.versions[0]) return { template: existing, version: existing.versions[0] };

  const template =
    existing ??
    (await prisma.levelTemplate.create({
      data: {
        name: "Original Keep-Track Sheet",
        description: "The original paper MY KEEP-TRACK SHEET: 100 hours, 36 attendance days, 80 RESTA units, 18 books and 11 x 3 spaced repetition (267 cells).",
      },
    }));

  const version = await prisma.templateVersion.create({
    data: {
      templateId: template.id,
      version: 1,
      status: "PUBLISHED",
      publishedAt: new Date(),
      notes: "Initial version reproducing the physical sheet.",
      rules: { create: ORIGINAL_RULES.map((text, i) => ({ text, displayOrder: i + 1 })) },
    },
  });

  for (const def of ORIGINAL_SHEET_SECTIONS) {
    const cells = generateCells(def);
    await prisma.templateSection.create({
      data: {
        versionId: version.id,
        key: def.key,
        type: def.type,
        title: def.title,
        description: def.description,
        displayOrder: def.displayOrder,
        cellCount: cells.length,
        rows: def.rows,
        columns: def.columns,
        numberingStart: def.numberingStart,
        labelFormat: def.labelFormat,
        config: JSON.stringify(def.config ?? {}),
        items: { create: cells },
      },
    });
  }
  return { template, version };
}

async function main() {
  const { template, version } = await seedOriginalTemplate();

  const a2 = await prisma.englishLevel.upsert({
    where: { code: "A2" },
    update: {},
    create: {
      code: "A2",
      name: "A2",
      description: "Elementary English learning level.",
      status: "ACTIVE",
      isDefault: true,
      displayOrder: 2,
      openEnrollment: true,
      templateId: template.id,
      publishedVersionId: version.id,
      objectives: JSON.stringify([
        "Complete 100 hours of self-study",
        "Attend 36 class sessions",
        "Finish 80 RESTA homework units",
        "Read 18 books",
        "Complete all 33 spaced repetition reviews",
      ]),
      completionRequirements: JSON.stringify({ minOverallPercent: 100 }),
    },
  });


  const adminEmail = (process.env.ADMIN_EMAIL ?? "admin@keeptrack.local").toLowerCase();
  const adminPassword = process.env.ADMIN_PASSWORD ?? "12345678";
  const admin = await prisma.user.findUnique({ where: { email: adminEmail } });
  if (!admin) {
    const user = await prisma.user.create({
      data: {
        email: adminEmail,
        passwordHash: await bcrypt.hash(adminPassword, 12),
        role: "ADMIN",
        emailVerifiedAt: new Date(),
        profile: { create: { fullName: "Administrator", className: "Staff" } },
        settings: { create: {} },
      },
    });
    const enrollment = await prisma.userLevelEnrollment.create({
      data: { userId: user.id, levelId: a2.id, templateVersionId: version.id },
    });
    await prisma.profile.update({ where: { userId: user.id }, data: { currentEnrollmentId: enrollment.id } });
    console.log(`Created admin ${adminEmail}`);
  }

  await prisma.systemSetting.upsert({
    where: { key: "registration" },
    update: {},
    create: { key: "registration", value: JSON.stringify({ requireEmailVerification: false }) },
  });

  const itemCount = await prisma.trackingItem.count({ where: { section: { versionId: version.id } } });
  console.log(`A2 template v${version.version}: ${itemCount} tracking cells`);
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
