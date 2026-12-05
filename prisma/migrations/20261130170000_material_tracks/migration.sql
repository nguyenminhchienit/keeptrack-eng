-- AlterTable
-- A plain ADD COLUMN (instead of rebuilding the table) so no foreign-key action can touch
-- homework / assignment links to materials when this runs on Turso.
ALTER TABLE "LearningMaterial" ADD COLUMN "tracks" TEXT NOT NULL DEFAULT '[]';
