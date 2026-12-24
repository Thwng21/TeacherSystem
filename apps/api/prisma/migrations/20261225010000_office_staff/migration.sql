-- Vai trò Giáo vụ: chỉ thêm mới, không đụng dữ liệu cũ
ALTER TYPE "RoleCode" ADD VALUE IF NOT EXISTS 'OFFICE';

-- Giáo vụ thuộc trường nào (chỉ thấy lớp và học sinh của trường đó)
CREATE TABLE "office_staff" (
    "userId" UUID NOT NULL,
    "schoolId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "office_staff_pkey" PRIMARY KEY ("userId")
);

CREATE INDEX "office_staff_schoolId_idx" ON "office_staff"("schoolId");

ALTER TABLE "office_staff" ADD CONSTRAINT "office_staff_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "office_staff" ADD CONSTRAINT "office_staff_schoolId_fkey" FOREIGN KEY ("schoolId") REFERENCES "schools"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- Chặn đọc thẳng qua API công khai của Supabase
ALTER TABLE "office_staff" ENABLE ROW LEVEL SECURITY;
