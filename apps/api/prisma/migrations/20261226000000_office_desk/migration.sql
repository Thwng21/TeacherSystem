-- Ban lam viec cua giao vu: chi them bang moi, khong dung du lieu cu
-- CreateTable
CREATE TABLE "teacher_leaves" (
    "id" UUID NOT NULL,
    "schoolId" UUID NOT NULL,
    "teacherId" UUID NOT NULL,
    "kind" VARCHAR(12) NOT NULL DEFAULT 'PERSONAL',
    "fromDate" DATE NOT NULL,
    "toDate" DATE NOT NULL,
    "periods" INTEGER[] DEFAULT ARRAY[]::INTEGER[],
    "reason" VARCHAR(255) NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "teacher_leaves_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lesson_substitutes" (
    "timetableEntryId" UUID NOT NULL,
    "schoolId" UUID NOT NULL,
    "substituteId" UUID,
    "note" VARCHAR(255) NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "lesson_substitutes_pkey" PRIMARY KEY ("timetableEntryId")
);

-- CreateTable
CREATE TABLE "student_leaves" (
    "id" UUID NOT NULL,
    "schoolId" UUID NOT NULL,
    "studentId" UUID NOT NULL,
    "fromDate" DATE NOT NULL,
    "toDate" DATE NOT NULL,
    "periods" INTEGER[] DEFAULT ARRAY[]::INTEGER[],
    "reason" VARCHAR(200) NOT NULL,
    "reportedBy" VARCHAR(120) NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "student_leaves_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "student_moves" (
    "id" UUID NOT NULL,
    "schoolId" UUID NOT NULL,
    "studentId" UUID NOT NULL,
    "kind" VARCHAR(8) NOT NULL,
    "date" DATE NOT NULL,
    "place" VARCHAR(200) NOT NULL DEFAULT '',
    "reason" VARCHAR(255) NOT NULL DEFAULT '',
    "className" VARCHAR(200) NOT NULL DEFAULT '',
    "memberIds" UUID[] DEFAULT ARRAY[]::UUID[],
    "wasActive" BOOLEAN NOT NULL DEFAULT true,
    "returnedOn" DATE,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "student_moves_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "office_documents" (
    "id" UUID NOT NULL,
    "schoolId" UUID NOT NULL,
    "kind" VARCHAR(8) NOT NULL,
    "year" INTEGER NOT NULL,
    "number" INTEGER NOT NULL,
    "suffix" VARCHAR(4) NOT NULL DEFAULT '',
    "date" DATE NOT NULL,
    "code" VARCHAR(80) NOT NULL DEFAULT '',
    "signedOn" DATE,
    "party" VARCHAR(200) NOT NULL DEFAULT '',
    "title" VARCHAR(500) NOT NULL,
    "handler" VARCHAR(120) NOT NULL DEFAULT '',
    "dueDate" DATE,
    "doneOn" DATE,
    "voidedAt" TIMESTAMP(3),
    "note" VARCHAR(500) NOT NULL DEFAULT '',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "office_documents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "office_collections" (
    "id" UUID NOT NULL,
    "schoolId" UUID NOT NULL,
    "title" VARCHAR(150) NOT NULL,
    "items" JSONB NOT NULL,
    "classIds" UUID[],
    "dueDate" DATE,
    "closedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "office_collections_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "office_collection_marks" (
    "collectionId" UUID NOT NULL,
    "studentId" UUID NOT NULL,
    "itemId" VARCHAR(12) NOT NULL,
    "state" VARCHAR(8) NOT NULL DEFAULT 'DONE',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "office_collection_marks_pkey" PRIMARY KEY ("collectionId","studentId","itemId")
);

-- CreateIndex
CREATE INDEX "teacher_leaves_schoolId_fromDate_idx" ON "teacher_leaves"("schoolId", "fromDate");

-- CreateIndex
CREATE INDEX "teacher_leaves_teacherId_idx" ON "teacher_leaves"("teacherId");

-- CreateIndex
CREATE INDEX "lesson_substitutes_schoolId_idx" ON "lesson_substitutes"("schoolId");

-- CreateIndex
CREATE INDEX "lesson_substitutes_substituteId_idx" ON "lesson_substitutes"("substituteId");

-- CreateIndex
CREATE INDEX "student_leaves_schoolId_fromDate_idx" ON "student_leaves"("schoolId", "fromDate");

-- CreateIndex
CREATE INDEX "student_leaves_studentId_idx" ON "student_leaves"("studentId");

-- CreateIndex
CREATE INDEX "student_moves_schoolId_date_idx" ON "student_moves"("schoolId", "date");

-- CreateIndex
CREATE INDEX "student_moves_studentId_idx" ON "student_moves"("studentId");

-- CreateIndex
CREATE UNIQUE INDEX "office_documents_schoolId_kind_year_number_suffix_key" ON "office_documents"("schoolId", "kind", "year", "number", "suffix");

-- CreateIndex
CREATE INDEX "office_collections_schoolId_idx" ON "office_collections"("schoolId");

-- CreateIndex
CREATE INDEX "office_collection_marks_studentId_idx" ON "office_collection_marks"("studentId");

-- AddForeignKey
ALTER TABLE "teacher_leaves" ADD CONSTRAINT "teacher_leaves_schoolId_fkey" FOREIGN KEY ("schoolId") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "teacher_leaves" ADD CONSTRAINT "teacher_leaves_teacherId_fkey" FOREIGN KEY ("teacherId") REFERENCES "teachers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lesson_substitutes" ADD CONSTRAINT "lesson_substitutes_schoolId_fkey" FOREIGN KEY ("schoolId") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lesson_substitutes" ADD CONSTRAINT "lesson_substitutes_timetableEntryId_fkey" FOREIGN KEY ("timetableEntryId") REFERENCES "timetable_entries"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "lesson_substitutes" ADD CONSTRAINT "lesson_substitutes_substituteId_fkey" FOREIGN KEY ("substituteId") REFERENCES "teachers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_leaves" ADD CONSTRAINT "student_leaves_schoolId_fkey" FOREIGN KEY ("schoolId") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_leaves" ADD CONSTRAINT "student_leaves_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "students"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_moves" ADD CONSTRAINT "student_moves_schoolId_fkey" FOREIGN KEY ("schoolId") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "student_moves" ADD CONSTRAINT "student_moves_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "students"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "office_documents" ADD CONSTRAINT "office_documents_schoolId_fkey" FOREIGN KEY ("schoolId") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "office_collections" ADD CONSTRAINT "office_collections_schoolId_fkey" FOREIGN KEY ("schoolId") REFERENCES "schools"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "office_collection_marks" ADD CONSTRAINT "office_collection_marks_collectionId_fkey" FOREIGN KEY ("collectionId") REFERENCES "office_collections"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "office_collection_marks" ADD CONSTRAINT "office_collection_marks_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "students"("id") ON DELETE CASCADE ON UPDATE CASCADE;


-- Chan doc thang qua API cong khai cua Supabase; may chu TeacherOS la chu bang nen khong bi anh huong
ALTER TABLE "teacher_leaves" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "lesson_substitutes" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "student_leaves" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "student_moves" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "office_documents" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "office_collections" ENABLE ROW LEVEL SECURITY;
ALTER TABLE "office_collection_marks" ENABLE ROW LEVEL SECURITY;
