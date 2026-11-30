-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_LearningMaterial" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "levelId" TEXT,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "type" TEXT NOT NULL DEFAULT 'LINK',
    "url" TEXT,
    "filePath" TEXT,
    "scriptPath" TEXT,
    "scriptText" TEXT,
    "tracks" TEXT NOT NULL DEFAULT '[]',
    "skill" TEXT,
    "isPublished" BOOLEAN NOT NULL DEFAULT true,
    "classroomId" TEXT,
    "createdById" TEXT,
    "deletedAt" DATETIME,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "LearningMaterial_levelId_fkey" FOREIGN KEY ("levelId") REFERENCES "EnglishLevel" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "LearningMaterial_classroomId_fkey" FOREIGN KEY ("classroomId") REFERENCES "Classroom" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "LearningMaterial_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_LearningMaterial" ("classroomId", "createdAt", "createdById", "deletedAt", "description", "filePath", "id", "isPublished", "levelId", "scriptPath", "scriptText", "skill", "title", "type", "updatedAt", "url") SELECT "classroomId", "createdAt", "createdById", "deletedAt", "description", "filePath", "id", "isPublished", "levelId", "scriptPath", "scriptText", "skill", "title", "type", "updatedAt", "url" FROM "LearningMaterial";
DROP TABLE "LearningMaterial";
ALTER TABLE "new_LearningMaterial" RENAME TO "LearningMaterial";
CREATE INDEX "LearningMaterial_levelId_idx" ON "LearningMaterial"("levelId");
CREATE INDEX "LearningMaterial_classroomId_idx" ON "LearningMaterial"("classroomId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

