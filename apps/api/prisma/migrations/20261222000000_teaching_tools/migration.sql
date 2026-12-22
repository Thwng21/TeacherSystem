-- AlterTable
ALTER TABLE "questions" ADD COLUMN     "contentHash" VARCHAR(64) NOT NULL DEFAULT '',
ADD COLUMN     "lastUsedAt" TIMESTAMP(3),
ADD COLUMN     "level" VARCHAR(8) NOT NULL DEFAULT 'TH',
ADD COLUMN     "source" VARCHAR(200),
ADD COLUMN     "subject" VARCHAR(60) NOT NULL DEFAULT 'Tin học',
ADD COLUMN     "usedCount" INTEGER NOT NULL DEFAULT 0;

-- AlterTable
ALTER TABLE "teaching_journals" ADD COLUMN     "homework" TEXT,
ADD COLUMN     "rating" VARCHAR(2),
ADD COLUMN     "studentNotes" JSONB NOT NULL DEFAULT '[]';

-- CreateTable
CREATE TABLE "assignment_options" (
    "assignmentId" UUID NOT NULL,
    "monitorFocus" BOOLEAN NOT NULL DEFAULT false,
    "requireFull" BOOLEAN NOT NULL DEFAULT false,
    "blockCopy" BOOLEAN NOT NULL DEFAULT false,
    "allowComments" BOOLEAN NOT NULL DEFAULT true,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "assignment_options_pkey" PRIMARY KEY ("assignmentId")
);

-- CreateTable
CREATE TABLE "submission_focus_events" (
    "id" UUID NOT NULL,
    "submissionId" UUID NOT NULL,
    "clientKey" VARCHAR(40) NOT NULL,
    "kind" VARCHAR(16) NOT NULL,
    "leftAt" TIMESTAMP(3) NOT NULL,
    "seconds" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "submission_focus_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "assignment_comments" (
    "id" UUID NOT NULL,
    "assignmentId" UUID NOT NULL,
    "studentId" UUID NOT NULL,
    "authorId" UUID NOT NULL,
    "fromTeacher" BOOLEAN NOT NULL DEFAULT false,
    "body" VARCHAR(2000) NOT NULL,
    "isPublic" BOOLEAN NOT NULL DEFAULT false,
    "readAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "deletedAt" TIMESTAMP(3),

    CONSTRAINT "assignment_comments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "parent_links" (
    "id" UUID NOT NULL,
    "studentId" UUID NOT NULL,
    "teacherId" UUID NOT NULL,
    "tokenHash" VARCHAR(64) NOT NULL,
    "message" VARCHAR(1000),
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "revokedAt" TIMESTAMP(3),
    "viewCount" INTEGER NOT NULL DEFAULT 0,
    "lastViewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "parent_links_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "seating_plans" (
    "id" UUID NOT NULL,
    "classId" UUID NOT NULL,
    "teacherId" UUID NOT NULL,
    "name" VARCHAR(80) NOT NULL DEFAULT 'Sơ đồ chính',
    "layout" JSONB NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "seating_plans_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "conduct_records" (
    "id" UUID NOT NULL,
    "classId" UUID NOT NULL,
    "studentId" UUID NOT NULL,
    "teacherId" UUID NOT NULL,
    "points" INTEGER NOT NULL,
    "reason" VARCHAR(120) NOT NULL,
    "note" VARCHAR(500),
    "date" DATE NOT NULL,
    "batchId" UUID NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "conduct_records_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "push_subscriptions" (
    "id" UUID NOT NULL,
    "userId" UUID NOT NULL,
    "endpoint" TEXT NOT NULL,
    "p256dh" VARCHAR(200) NOT NULL,
    "auth" VARCHAR(100) NOT NULL,
    "device" VARCHAR(120),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastSentAt" TIMESTAMP(3),

    CONSTRAINT "push_subscriptions_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "shared_items" (
    "id" UUID NOT NULL,
    "ownerId" UUID NOT NULL,
    "kind" VARCHAR(16) NOT NULL,
    "itemId" UUID NOT NULL,
    "title" VARCHAR(200) NOT NULL,
    "description" VARCHAR(1000),
    "subject" VARCHAR(60) NOT NULL DEFAULT 'Tin học',
    "gradeLevel" INTEGER,
    "teacherIds" UUID[] DEFAULT ARRAY[]::UUID[],
    "copyCount" INTEGER NOT NULL DEFAULT 0,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "shared_items_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "submission_focus_events_submissionId_clientKey_key" ON "submission_focus_events"("submissionId", "clientKey");

-- CreateIndex
CREATE INDEX "assignment_comments_assignmentId_studentId_createdAt_idx" ON "assignment_comments"("assignmentId", "studentId", "createdAt");

-- CreateIndex
CREATE INDEX "assignment_comments_studentId_idx" ON "assignment_comments"("studentId");

-- CreateIndex
CREATE UNIQUE INDEX "parent_links_tokenHash_key" ON "parent_links"("tokenHash");

-- CreateIndex
CREATE INDEX "parent_links_studentId_idx" ON "parent_links"("studentId");

-- CreateIndex
CREATE INDEX "parent_links_teacherId_idx" ON "parent_links"("teacherId");

-- CreateIndex
CREATE INDEX "seating_plans_classId_teacherId_idx" ON "seating_plans"("classId", "teacherId");

-- CreateIndex
CREATE INDEX "conduct_records_classId_date_idx" ON "conduct_records"("classId", "date");

-- CreateIndex
CREATE INDEX "conduct_records_studentId_date_idx" ON "conduct_records"("studentId", "date");

-- CreateIndex
CREATE INDEX "conduct_records_batchId_idx" ON "conduct_records"("batchId");

-- CreateIndex
CREATE UNIQUE INDEX "push_subscriptions_endpoint_key" ON "push_subscriptions"("endpoint");

-- CreateIndex
CREATE INDEX "push_subscriptions_userId_idx" ON "push_subscriptions"("userId");

-- CreateIndex
CREATE INDEX "shared_items_ownerId_idx" ON "shared_items"("ownerId");

-- CreateIndex
CREATE INDEX "shared_items_kind_gradeLevel_idx" ON "shared_items"("kind", "gradeLevel");

-- CreateIndex
CREATE UNIQUE INDEX "shared_items_kind_itemId_key" ON "shared_items"("kind", "itemId");

-- CreateIndex
CREATE INDEX "questions_ownerTeacherId_contentHash_idx" ON "questions"("ownerTeacherId", "contentHash");

-- AddForeignKey
ALTER TABLE "assignment_options" ADD CONSTRAINT "assignment_options_assignmentId_fkey" FOREIGN KEY ("assignmentId") REFERENCES "assignments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "submission_focus_events" ADD CONSTRAINT "submission_focus_events_submissionId_fkey" FOREIGN KEY ("submissionId") REFERENCES "submissions"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assignment_comments" ADD CONSTRAINT "assignment_comments_assignmentId_fkey" FOREIGN KEY ("assignmentId") REFERENCES "assignments"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assignment_comments" ADD CONSTRAINT "assignment_comments_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "students"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "assignment_comments" ADD CONSTRAINT "assignment_comments_authorId_fkey" FOREIGN KEY ("authorId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "parent_links" ADD CONSTRAINT "parent_links_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "students"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "parent_links" ADD CONSTRAINT "parent_links_teacherId_fkey" FOREIGN KEY ("teacherId") REFERENCES "teachers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "seating_plans" ADD CONSTRAINT "seating_plans_classId_fkey" FOREIGN KEY ("classId") REFERENCES "classes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "seating_plans" ADD CONSTRAINT "seating_plans_teacherId_fkey" FOREIGN KEY ("teacherId") REFERENCES "teachers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "conduct_records" ADD CONSTRAINT "conduct_records_classId_fkey" FOREIGN KEY ("classId") REFERENCES "classes"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "conduct_records" ADD CONSTRAINT "conduct_records_studentId_fkey" FOREIGN KEY ("studentId") REFERENCES "students"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "conduct_records" ADD CONSTRAINT "conduct_records_teacherId_fkey" FOREIGN KEY ("teacherId") REFERENCES "teachers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "push_subscriptions" ADD CONSTRAINT "push_subscriptions_userId_fkey" FOREIGN KEY ("userId") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "shared_items" ADD CONSTRAINT "shared_items_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "teachers"("id") ON DELETE CASCADE ON UPDATE CASCADE;

