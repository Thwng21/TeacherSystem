-- Bài thực hành tạo từ phiếu soạn sẵn (thư viện phiếu thực hành)
ALTER TABLE "practice_exercises" ADD COLUMN "kitKey" VARCHAR(80);
CREATE INDEX "practice_exercises_ownerTeacherId_kitKey_idx" ON "practice_exercises"("ownerTeacherId", "kitKey");
