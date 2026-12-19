-- Giao bài / trò chơi cho từng học sinh: rỗng = cả lớp
ALTER TABLE "assignment_classes" ADD COLUMN "studentIds" UUID[] NOT NULL DEFAULT ARRAY[]::UUID[];
