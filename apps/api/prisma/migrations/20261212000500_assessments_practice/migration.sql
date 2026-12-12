-- ─── Bài tập & kiểm tra + Phòng thực hành ───
-- Bài kiểm tra trên giấy: giáo viên nhập điểm từng học sinh rồi "trả bài" (công bố điểm).
ALTER TYPE "AssignmentType" ADD VALUE IF NOT EXISTS 'PAPER';

-- Câu hỏi của bài trực tuyến (JSON, xem packages/shared/src/assessment.ts) và loại đánh giá (TX/GK/CK).
ALTER TABLE "assignments" ADD COLUMN "questions" JSONB;
ALTER TABLE "assignments" ADD COLUMN "assessmentKind" VARCHAR(16);

-- Nhận xét của giáo viên đi kèm điểm.
ALTER TABLE "grades" ADD COLUMN "comment" TEXT;

-- Truy vấn "điểm của em" và sổ điểm theo học sinh.
CREATE INDEX IF NOT EXISTS "submissions_studentId_idx" ON "submissions"("studentId");
