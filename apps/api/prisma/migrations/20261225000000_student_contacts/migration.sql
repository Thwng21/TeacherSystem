-- Liên hệ gia đình của học sinh: bảng riêng, chỉ thêm mới, không đụng dữ liệu cũ
CREATE TABLE "student_contacts" (
    "studentId" UUID NOT NULL,
    "phone" VARCHAR(20),
    "address" VARCHAR(255),
    "note" VARCHAR(500),
    "guardians" JSONB NOT NULL DEFAULT '[]',
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "student_contacts_pkey" PRIMARY KEY ("studentId")
);

-- AddForeignKey
ALTER TABLE "student_contacts" ADD CONSTRAINT "student_contacts_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "students"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Chặn đọc thẳng qua API công khai của Supabase; máy chủ TeacherOS là chủ bảng nên không bị ảnh hưởng
ALTER TABLE "student_contacts" ENABLE ROW LEVEL SECURITY;
