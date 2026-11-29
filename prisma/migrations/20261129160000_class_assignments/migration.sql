-- CreateTable
CREATE TABLE "ClassAssignment" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "classroomId" TEXT NOT NULL,
    "createdById" TEXT,
    "kind" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "dueDate" TEXT,
    "priority" TEXT NOT NULL DEFAULT 'MEDIUM',
    "materialId" TEXT,
    "author" TEXT,
    "totalPages" INTEGER,
    "words" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "ClassAssignment_classroomId_fkey" FOREIGN KEY ("classroomId") REFERENCES "Classroom" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "ClassAssignment_createdById_fkey" FOREIGN KEY ("createdById") REFERENCES "User" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "ClassAssignment_materialId_fkey" FOREIGN KEY ("materialId") REFERENCES "LearningMaterial" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);

-- RedefineTables
PRAGMA defer_foreign_keys=ON;
PRAGMA foreign_keys=OFF;
CREATE TABLE "new_Book" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "enrollmentId" TEXT NOT NULL,
    "slotNumber" INTEGER,
    "title" TEXT NOT NULL,
    "author" TEXT,
    "coverUrl" TEXT,
    "description" TEXT,
    "status" TEXT NOT NULL DEFAULT 'WANT_TO_READ',
    "currentPage" INTEGER NOT NULL DEFAULT 0,
    "totalPages" INTEGER,
    "startedAt" DATETIME,
    "completedAt" DATETIME,
    "deletedAt" DATETIME,
    "assignmentId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "Book_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Book_enrollmentId_fkey" FOREIGN KEY ("enrollmentId") REFERENCES "UserLevelEnrollment" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "Book_assignmentId_fkey" FOREIGN KEY ("assignmentId") REFERENCES "ClassAssignment" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_Book" ("author", "completedAt", "coverUrl", "createdAt", "currentPage", "deletedAt", "description", "enrollmentId", "id", "slotNumber", "startedAt", "status", "title", "totalPages", "updatedAt", "userId") SELECT "author", "completedAt", "coverUrl", "createdAt", "currentPage", "deletedAt", "description", "enrollmentId", "id", "slotNumber", "startedAt", "status", "title", "totalPages", "updatedAt", "userId" FROM "Book";
DROP TABLE "Book";
ALTER TABLE "new_Book" RENAME TO "Book";
CREATE INDEX "Book_enrollmentId_idx" ON "Book"("enrollmentId");
CREATE INDEX "Book_assignmentId_idx" ON "Book"("assignmentId");
CREATE TABLE "new_HomeworkTask" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "unitId" TEXT,
    "lessonId" TEXT,
    "materialId" TEXT,
    "enrollmentId" TEXT NOT NULL,
    "title" TEXT NOT NULL,
    "description" TEXT,
    "status" TEXT NOT NULL DEFAULT 'TODO',
    "priority" TEXT NOT NULL DEFAULT 'MEDIUM',
    "dueDate" TEXT,
    "completedAt" DATETIME,
    "assignmentId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "HomeworkTask_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "HomeworkTask_unitId_fkey" FOREIGN KEY ("unitId") REFERENCES "CourseUnit" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "HomeworkTask_lessonId_fkey" FOREIGN KEY ("lessonId") REFERENCES "Lesson" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "HomeworkTask_materialId_fkey" FOREIGN KEY ("materialId") REFERENCES "LearningMaterial" ("id") ON DELETE SET NULL ON UPDATE CASCADE,
    CONSTRAINT "HomeworkTask_enrollmentId_fkey" FOREIGN KEY ("enrollmentId") REFERENCES "UserLevelEnrollment" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "HomeworkTask_assignmentId_fkey" FOREIGN KEY ("assignmentId") REFERENCES "ClassAssignment" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_HomeworkTask" ("completedAt", "createdAt", "description", "dueDate", "enrollmentId", "id", "lessonId", "materialId", "priority", "status", "title", "unitId", "updatedAt", "userId") SELECT "completedAt", "createdAt", "description", "dueDate", "enrollmentId", "id", "lessonId", "materialId", "priority", "status", "title", "unitId", "updatedAt", "userId" FROM "HomeworkTask";
DROP TABLE "HomeworkTask";
ALTER TABLE "new_HomeworkTask" RENAME TO "HomeworkTask";
CREATE INDEX "HomeworkTask_userId_enrollmentId_idx" ON "HomeworkTask"("userId", "enrollmentId");
CREATE INDEX "HomeworkTask_assignmentId_idx" ON "HomeworkTask"("assignmentId");
CREATE TABLE "new_VocabularyCollection" (
    "id" TEXT NOT NULL PRIMARY KEY,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "description" TEXT,
    "assignmentId" TEXT,
    "createdAt" DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" DATETIME NOT NULL,
    CONSTRAINT "VocabularyCollection_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User" ("id") ON DELETE CASCADE ON UPDATE CASCADE,
    CONSTRAINT "VocabularyCollection_assignmentId_fkey" FOREIGN KEY ("assignmentId") REFERENCES "ClassAssignment" ("id") ON DELETE SET NULL ON UPDATE CASCADE
);
INSERT INTO "new_VocabularyCollection" ("createdAt", "description", "id", "name", "updatedAt", "userId") SELECT "createdAt", "description", "id", "name", "updatedAt", "userId" FROM "VocabularyCollection";
DROP TABLE "VocabularyCollection";
ALTER TABLE "new_VocabularyCollection" RENAME TO "VocabularyCollection";
CREATE INDEX "VocabularyCollection_assignmentId_idx" ON "VocabularyCollection"("assignmentId");
PRAGMA foreign_keys=ON;
PRAGMA defer_foreign_keys=OFF;

-- CreateIndex
CREATE INDEX "ClassAssignment_classroomId_idx" ON "ClassAssignment"("classroomId");

