# TeacherOS — Thiết kế cơ sở dữ liệu

Nguồn sự thật: [`apps/api/prisma/schema.prisma`](../apps/api/prisma/schema.prisma). Sơ đồ quan hệ: [`ERD.md`](./ERD.md).

## 1. Quy ước

| Quy ước | Áp dụng |
|---|---|
| Khóa chính | UUID v4 (`@db.Uuid`) — không lộ số lượng bản ghi, an toàn khi gộp dữ liệu nhiều trường |
| Tên bảng | `snake_case` số nhiều (`class_members`); tên cột giữ camelCase của Prisma |
| Thời gian | `createdAt`, `updatedAt` (timestamptz mặc định của Prisma = `timestamp(3)` UTC); ngày học dùng `DATE` |
| Soft delete | `deletedAt` cho thực thể người dùng "xóa" được: `users`, `schools`, `teachers`, `students`, `classes`, `curricula`, `lesson_plans`, `assignments`, `questions`, `resources`, `practice_exercises` |
| Hard delete | Bảng con/phụ thuộc (thành viên, bản ghi điểm danh, đáp án…) xóa theo cascade khi cha bị xóa cứng |
| Tiền/điểm | `Decimal(6,2)` — tránh sai số dấu phẩy động khi tính điểm |
| JSON | Chỉ dùng cho dữ liệu có cấu trúc thay đổi theo loại (đáp án theo dạng câu hỏi, các bước bài thực hành, snapshot giáo án, metadata audit) |

## 2. Nhóm bảng

### 2.1 IDENTITY — `users`, `profiles`, `roles`, `user_roles`, `refresh_tokens`, `password_reset_tokens`

- **`users`** tách khỏi hồ sơ nghiệp vụ. Giáo viên có `email`, học sinh có `username` (= mã học sinh). Cả hai `UNIQUE`, nullable.
- **`profiles`** 1–1 với user: họ tên, tên hiển thị, avatar, chức danh, `preferences` (JSON — tùy chỉnh giao diện cá nhân của thầy Thương).
- **`roles` + `user_roles`** (n–n): một người nhiều vai trò. Bảng `roles` là danh mục cố định được seed (`SYSTEM_ADMIN`, `TEACHER`, `STUDENT`), dùng enum `RoleCode` để code an toàn kiểu.
- **`refresh_tokens`**: chỉ lưu `tokenHash` (SHA-256). `familyId` + `replacedById` để phát hiện token bị dùng lại sau xoay vòng.
- **`password_reset_tokens`**: hash, `expiresAt` (30 phút), `usedAt` (dùng một lần).
- Trường bảo mật trên `users`: `failedLoginCount`, `lockedUntil`, `mustChangePassword`, `passwordChangedAt`.

### 2.2 SCHOOL — `schools`, `academic_years`, `terms`, `teachers`, `students`, `classes`, `class_members`, `teacher_classes`

- **`schools.code`** là tiền tố mã học sinh; là "tenant key" khi mở rộng nhiều trường.
- **`academic_years`** `UNIQUE(schoolId, name)`; cờ `isCurrent` (service đảm bảo mỗi trường chỉ một năm hiện hành, trong transaction).
- **`terms`** `UNIQUE(academicYearId, order)`.
- **`classes`** thuộc một trường và một năm học; `UNIQUE(academicYearId, name)` — năm sau có thể có lại "6A1". `code` = mã lớp ngẫu nhiên 6 ký tự, **chỉ để xác định lớp**.
- **`students`** `UNIQUE(schoolId, studentCode)`; mã học sinh đồng thời là `users.username` (unique toàn hệ thống).
- **`class_members`** là **lịch sử** thành viên, không phải bảng nối thuần: có `status`, `joinedAt`, `leftAt`. Ràng buộc *một học sinh chỉ một bản ghi ACTIVE trong một lớp* được thực thi bằng **partial unique index** (Prisma không biểu diễn được, thêm bằng SQL trong migration):
  ```sql
  CREATE UNIQUE INDEX class_members_active_unique
    ON class_members ("classId", "studentId") WHERE status = 'ACTIVE';
  ```
- **`teacher_classes`** `UNIQUE(teacherId, classId, role)`: một giáo viên có thể vừa dạy bộ môn vừa chủ nhiệm một lớp.

### 2.3 SCHEDULE — `timetable_entries`, `calendar_events`, `attendance_sessions`, `attendance_records`, `attendance_audit_logs`

- **`timetable_entries`** = **một tiết cụ thể có ngày**. Lịch lặp hằng tuần được *sinh* thành nhiều bản ghi chung `seriesId` (cho phép sửa riêng từng tiết: đổi phòng, nghỉ, đổi bài).
  - `UNIQUE(teacherId, date, period)`: giáo viên không thể có hai tiết trùng.
  - Đổi tiết/dạy bù: tiết gốc `RESCHEDULED`, tiết mới `MAKEUP` trỏ `rescheduledFromId` (1–1).
  - Liên kết tùy chọn tới `curriculum_lessons` (bài dự kiến) và `lesson_plans` (giáo án).
- **`calendar_events`**: lịch cá nhân/họp/dự giờ/kiểm tra/nghỉ — không phải tiết dạy.
- **`attendance_sessions`** 0..1 với tiết dạy (`UNIQUE timetableEntryId`). QR: lưu `qrTokenHash` + `qrExpiresAt` + `qrRotation`; token gốc chỉ nằm trong QR đang hiển thị. Token xoay vòng mỗi 30 giây.
- **`attendance_records`** `UNIQUE(sessionId, studentId)` → quét lại/gửi lại request không tạo bản ghi thứ hai (chống replay ở tầng DB).
- **`attendance_audit_logs`**: mọi thay đổi trạng thái (ai, từ → đến, lý do).

### 2.4 CURRICULUM — `curricula`, `class_curricula`, `curriculum_units`, `curriculum_lessons`, `lesson_plans`, `lesson_plan_versions`, `lesson_activities`, `lesson_resources`, `teaching_journals`

- Phân phối chương trình **không hardcode**: thuộc giáo viên, có `framework`, `textbookSeries`, `gradeLevel`; sao chép năm trước qua `copiedFromId`.
- **Tiến độ được tính, không lưu**: một bài được coi là "đã dạy" với lớp X khi có `timetable_entries` của lớp X trỏ tới bài đó với `status = TAUGHT` (hoặc có nhật ký). Vì vậy không có cột `status` trên `curriculum_lessons` — tránh dữ liệu mâu thuẫn khi một phân phối dùng cho nhiều lớp. `class_curricula` cho biết lớp theo phân phối nào.
- **`lesson_plans`**: các trường theo mẫu giáo án (mục tiêu, kiến thức, năng lực, phẩm chất, thiết bị, học liệu). `version` tăng mỗi lần "lưu phiên bản"; snapshot đầy đủ ở `lesson_plan_versions`. Tự lưu (autosave) chỉ cập nhật bản hiện hành, không tạo version.
- **`lesson_activities`**: 5 pha `LessonPhase`, mỗi hoạt động có mục tiêu, nội dung, tổ chức, sản phẩm, đánh giá, thời lượng.
- **`teaching_journals`** 1–1 với tiết dạy.

### 2.5 ASSIGNMENT — `assignments`, `assignment_classes`, `questions`, `question_options`, `assignment_questions`, `submissions`, `submission_answers`, `grades`, `feedbacks`

- **Ngân hàng câu hỏi**: `questions` thuộc giáo viên, gắn vào bài qua `assignment_questions` (thứ tự, điểm riêng cho bài đó). `onDelete: Restrict` từ bảng nối → không xóa được câu hỏi đang dùng (dùng soft delete).
- **`assignment_classes`**: giao một bài cho nhiều lớp, hạn nộp riêng từng lớp.
- **`submissions`** `UNIQUE(assignmentId, studentId, attemptNo)` — số lần làm lại có kiểm soát.
- **`submission_answers`** `answer` JSON theo dạng câu; điểm tự động và điểm thủ công tách cột.
- **`grades`** 1–1 với submission, có `DRAFT`/`PUBLISHED` → học sinh chỉ thấy khi giáo viên công bố và đúng `resultVisibility`.

### 2.6 LIBRARY & PRACTICE — `files`, `resource_categories`, `resources`, `resource_tags`, `resource_taggings`, `resource_shares`, `practice_exercises`

- **`files`**: metadata chung cho mọi file tải lên (học liệu, bài nộp), có `sha256` để phát hiện trùng.
- **`resource_categories`** dạng cây (`parentId`), seed các danh mục: Tin học 6…12, Scratch, Word, Excel, PowerPoint, Internet, An toàn thông tin, Thuật toán, Lập trình, STEM.
- **`resource_shares`**: chia sẻ học liệu tới lớp cụ thể.
- **`practice_exercises`**: bài thực hành Scratch có `steps` và `rubric` (JSON). Nộp bài đi qua `assignments(type=SCRATCH, practiceId)` → tái sử dụng toàn bộ luồng nộp/chấm.

### 2.7 NOTIFICATION, AI, AUDIT

- **`notifications`** + **`notification_recipients`** (fan-out, `readAt` theo người nhận, index `(userId, readAt)` cho đếm chưa đọc).
- **`ai_conversations`**, **`ai_messages`**, **`ai_usage_logs`** (token, chi phí ước tính micro-USD → hạn mức).
- **`audit_logs`**: `action`, `entityType`, `entityId`, `metadata` (không chứa mật khẩu/token/họ tên đầy đủ).
- **`system_settings`**: key–value JSON cho cấu hình hệ thống.

## 3. Chính sách onDelete

| Quan hệ | Hành vi | Lý do |
|---|---|---|
| Năm học/Lớp/Giáo viên/Học sinh → `schools` | `Restrict` | Không bao giờ xóa trường khi còn dữ liệu |
| `classes` → `academic_years` | `Restrict` | Giữ lịch sử |
| `users` → profile, roles, tokens, teacher, student | `Cascade` | Xóa cứng tài khoản (chỉ khi thực thi yêu cầu xóa dữ liệu) xóa sạch dữ liệu phụ thuộc |
| Bản ghi con (thành viên, tiết, điểm danh, đáp án…) | `Cascade` | Không có ý nghĩa khi cha mất |
| Liên kết tùy chọn (giáo án ↔ tiết, bài ↔ phân phối, người tạo) | `SetNull` | Xóa giáo án không được xóa tiết dạy |
| `assignment_questions`/`submission_answers` → `questions` | `Restrict` | Bảo toàn bài đã làm |

## 4. Index chính (ngoài khóa chính/unique)

| Index | Phục vụ truy vấn |
|---|---|
| `timetable_entries(teacherId, date, period)` unique, `(classId, date)`, `(date)` | Lịch hôm nay/tuần của GV; lịch của lớp (HS) |
| `class_members(classId, status)`, `(studentId, status)` | Danh sách lớp; lớp của học sinh |
| `assignment_classes(classId, dueAt)` | Bài sắp đến hạn của học sinh |
| `submissions(assignmentClassId, status)` | Đã nộp/chưa nộp, chờ chấm |
| `notification_recipients(userId, readAt)` | Đếm thông báo chưa đọc |
| `questions(tags)` GIN | Lọc ngân hàng câu hỏi theo thẻ |
| `refresh_tokens(familyId)`, `(expiresAt)` | Thu hồi family, dọn token hết hạn |
| `audit_logs(entityType, entityId)`, `(actorId, createdAt)` | Tra cứu nhật ký |

## 5. Transaction

Các nghiệp vụ sau bắt buộc chạy trong `prisma.$transaction`:
- Tạo học sinh = `users` + `user_roles` + `profiles` + `students` + `class_members`.
- Import Excel hàng loạt (toàn bộ hoặc không gì cả; lỗi trả về theo dòng).
- Chuyển lớp (đóng membership cũ + tạo mới).
- Xoay vòng refresh token (thu hồi cũ + tạo mới).
- Đặt năm học hiện hành (bỏ cờ các năm khác).
- (Phase 3) Nộp bài + chấm tự động; xác nhận điểm danh cuối cùng.

## 6. Lưu trữ & xóa dữ liệu

| Dữ liệu | Thời hạn | Cơ chế |
|---|---|---|
| Refresh token hết hạn/thu hồi | 30 ngày | Job dọn dẹp (Phase 6) |
| Password reset token | 7 ngày | Job dọn dẹp |
| Audit log | 2 năm | Job dọn dẹp |
| Dữ liệu học sinh đã rời trường | Giữ đến hết năm học tiếp theo, sau đó ẩn danh hóa theo yêu cầu nhà trường | Thao tác quản trị (Phase 6) |
| Backup | 14 bản gần nhất | `backup.sh` |

## 7. Mở rộng nhiều trường/nhiều giáo viên

Mọi thực thể gốc (lớp, học sinh, giáo viên, năm học, phân phối) đã có `schoolId`. Khi mở rộng: thêm kiểm tra `schoolId` vào `AccessService` (giáo viên/admin cấp trường chỉ thấy trường mình) và có thể bật Row-Level Security của PostgreSQL. Không cần đổi cấu trúc bảng.
