-- Chạy một lần khi container PostgreSQL khởi tạo volume mới.
-- Bảng và chỉ mục do Prisma Migrate quản lý; ở đây chỉ đặt múi giờ mặc định của database.
ALTER DATABASE teacheros SET timezone TO 'Asia/Ho_Chi_Minh';
