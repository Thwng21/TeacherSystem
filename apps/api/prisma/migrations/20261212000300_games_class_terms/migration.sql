-- ─── Trò chơi học tập ───
-- Dùng lại bảng assignments (giao lớp, hạn) + submissions (mỗi lượt chơi).
-- Một bài là trò chơi khi "gameTemplate" khác NULL.
ALTER TABLE "assignments" ADD COLUMN "gameTemplate" VARCHAR(32);
ALTER TABLE "assignments" ADD COLUMN "gameData" JSONB;
ALTER TABLE "submissions" ADD COLUMN "result" JSONB;
ALTER TABLE "submissions" ADD COLUMN "durationSeconds" INTEGER;
CREATE INDEX "assignments_teacherId_gameTemplate_idx" ON "assignments"("teacherId", "gameTemplate");

-- ─── Lớp học: tên tự do + học kỳ ───
-- Tên lớp tự do (CLB, bồi dưỡng…), không còn giới hạn dạng "6A1".
ALTER TABLE "classes" ALTER COLUMN "name" TYPE VARCHAR(60);

-- Lớp gắn với học kỳ; NULL = cả năm học.
ALTER TABLE "classes" ADD COLUMN "termId" UUID;
ALTER TABLE "classes" ADD CONSTRAINT "classes_termId_fkey"
  FOREIGN KEY ("termId") REFERENCES "terms"("id") ON DELETE SET NULL ON UPDATE CASCADE;
CREATE INDEX "classes_academicYearId_termId_idx" ON "classes"("academicYearId", "termId");

-- Tên lớp không trùng trong cùng năm học + học kỳ, chỉ tính lớp chưa xóa.
-- (Postgres coi NULL là khác nhau nên lớp "cả năm" cần index riêng.)
DROP INDEX IF EXISTS "classes_academicYearId_name_key";
-- So sánh không phân biệt hoa thường ("6a1" = "6A1"), khớp với kiểm tra ở API.
CREATE UNIQUE INDEX "classes_name_year_unique" ON "classes" ("academicYearId", lower("name"))
  WHERE "termId" IS NULL AND "deletedAt" IS NULL;
CREATE UNIQUE INDEX "classes_name_year_term_unique" ON "classes" ("academicYearId", "termId", lower("name"))
  WHERE "termId" IS NOT NULL AND "deletedAt" IS NULL;
