-- Bố cục in đề kiểm tra (tên trường, tên đề, môn, thời gian, số mã đề…) — xem packages/shared/src/exam-layout.ts
ALTER TABLE "assignments" ADD COLUMN "paperLayout" JSONB;
