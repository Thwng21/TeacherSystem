-- Giáo viên tự đăng ký: tài khoản đầu tiên là quản trị, các tài khoản sau chờ duyệt.
ALTER TYPE "UserStatus" ADD VALUE IF NOT EXISTS 'PENDING';
