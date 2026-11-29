-- DropIndex
DROP INDEX "Achievement_code_key";

-- DropIndex
DROP INDEX "ActiveTimer_userId_key";

-- DropIndex
DROP INDEX "Goal_userId_idx";

-- DropIndex
DROP INDEX "UserAchievement_userId_achievementId_key";

-- DropTable
PRAGMA foreign_keys=off;
DROP TABLE "Achievement";
PRAGMA foreign_keys=on;

-- DropTable
PRAGMA foreign_keys=off;
DROP TABLE "ActiveTimer";
PRAGMA foreign_keys=on;

-- DropTable
PRAGMA foreign_keys=off;
DROP TABLE "Goal";
PRAGMA foreign_keys=on;

-- DropTable
PRAGMA foreign_keys=off;
DROP TABLE "UserAchievement";
PRAGMA foreign_keys=on;

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_StudySession" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "enrollmentId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "skill" TEXT NOT NULL,
    "startedAt" DATETIME NOT NULL,
    "endedAt" DATETIME NOT NULL,
    "durationMinutes" INTEGER NOT NULL,
    "localDate" TEXT NOT NULL,
    "notes" TEXT,
    "source" TEXT NOT NULL DEFAULT 'SHEET',
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "StudySession_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "StudySession_enrollmentId_fkey" FOREIGN KEY ("enrollmentId") REFERENCES "UserLevelEnrollment" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_StudySession" ("createdAt", "durationMinutes", "endedAt", "enrollmentId", "id", "localDate", "notes", "skill", "source", "startedAt", "title", "updatedAt", "userId") SELECT "createdAt", "durationMinutes", "endedAt", "enrollmentId", "id", "localDate", "notes", "skill", "source", "startedAt", "title", "updatedAt", "userId" FROM "StudySession";
DROP TABLE "StudySession";
ALTER TABLE "new_StudySession" RENAME TO "StudySession";
CREATE INDEX "StudySession_userId_localDate_idx" ON "StudySession"("userId", "localDate");
CREATE INDEX "StudySession_enrollmentId_idx" ON "StudySession"("enrollmentId");
CREATE TABLE "new_UserSettings" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "theme" TEXT NOT NULL DEFAULT 'light',
    "timezone" TEXT NOT NULL DEFAULT 'Asia/Ho_Chi_Minh',
    "dailyTargetMinutes" INTEGER NOT NULL DEFAULT 60,
    "reminderTime" TEXT NOT NULL DEFAULT '20:00',
    "preferredStudyDays" TEXT NOT NULL DEFAULT '[1,2,3,4,5,6,0]',
    "notifyDaily" BOOLEAN NOT NULL DEFAULT true,
    "notifyVocab" BOOLEAN NOT NULL DEFAULT true,
    "notifyHomework" BOOLEAN NOT NULL DEFAULT true,
    "notifyStreak" BOOLEAN NOT NULL DEFAULT true,
    "notifyLevels" BOOLEAN NOT NULL DEFAULT true,
    "browserNotifications" BOOLEAN NOT NULL DEFAULT false,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "UserSettings_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE
);
INSERT INTO "new_UserSettings" ("browserNotifications", "createdAt", "dailyTargetMinutes", "id", "notifyDaily", "notifyHomework", "notifyLevels", "notifyStreak", "notifyVocab", "preferredStudyDays", "reminderTime", "theme", "timezone", "updatedAt", "userId") SELECT "browserNotifications", "createdAt", "dailyTargetMinutes", "id", "notifyDaily", "notifyHomework", "notifyLevels", "notifyStreak", "notifyVocab", "preferredStudyDays", "reminderTime", "theme", "timezone", "updatedAt", "userId" FROM "UserSettings";
DROP TABLE "UserSettings";
ALTER TABLE "new_UserSettings" RENAME TO "UserSettings";
CREATE UNIQUE INDEX "UserSettings_userId_key" ON "UserSettings"("userId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

