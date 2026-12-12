-- Kho học liệu: giao một bài trong danh mục (packages/shared/src/library-catalog.ts) cho lớp,
-- và gắn tài liệu giáo viên tải lên vào một bài trong danh mục.
ALTER TYPE "ResourceType" ADD VALUE IF NOT EXISTS 'LESSON';
ALTER TABLE "resources" ADD COLUMN "lessonKey" VARCHAR(80);
CREATE INDEX "resources_ownerId_lessonKey_idx" ON "resources"("ownerId", "lessonKey");
