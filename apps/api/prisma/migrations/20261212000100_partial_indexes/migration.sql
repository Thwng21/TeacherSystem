-- Partial / expression indexes that Prisma schema cannot express.

-- A student has at most one ACTIVE membership in a given class.
CREATE UNIQUE INDEX "class_members_active_unique"
  ON "class_members" ("classId", "studentId")
  WHERE "status" = 'ACTIVE';

-- Only one current academic year per school.
CREATE UNIQUE INDEX "academic_years_one_current_per_school"
  ON "academic_years" ("schoolId")
  WHERE "isCurrent" = true;

-- Active teacher assignment lookup (permission checks run on every class request).
CREATE INDEX "teacher_classes_active_idx"
  ON "teacher_classes" ("teacherId", "classId")
  WHERE "unassignedAt" IS NULL;

-- Case-insensitive uniqueness for login identifiers.
CREATE UNIQUE INDEX "users_email_lower_unique" ON "users" (lower("email")) WHERE "email" IS NOT NULL;
CREATE UNIQUE INDEX "users_username_lower_unique" ON "users" (lower("username")) WHERE "username" IS NOT NULL;
