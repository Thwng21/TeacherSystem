-- Điểm có thể để trống: học sinh vắng kiểm tra (chờ kiểm tra bù) vẫn có bản ghi để nhận xét / trả bài.
ALTER TABLE "grades" ALTER COLUMN "score" DROP NOT NULL;
