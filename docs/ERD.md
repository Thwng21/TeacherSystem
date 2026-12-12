# TeacherOS — ERD

Sơ đồ chia theo nhóm để dễ đọc (Mermaid — GitHub/VS Code hiển thị trực tiếp). Ký hiệu: `||--o{` một–nhiều, `||--o|` một–không/một.

## 1. Identity & School

```mermaid
erDiagram
  users ||--o| profiles : has
  users ||--o{ user_roles : has
  roles ||--o{ user_roles : grants
  users ||--o{ refresh_tokens : owns
  users ||--o{ password_reset_tokens : owns
  users ||--o| teachers : "is a"
  users ||--o| students : "is a"

  schools ||--o{ academic_years : has
  academic_years ||--o{ terms : has
  schools ||--o{ classes : has
  academic_years ||--o{ classes : "runs in"
  schools ||--o{ teachers : employs
  schools ||--o{ students : enrolls

  classes ||--o{ class_members : has
  students ||--o{ class_members : "member history"
  teachers ||--o{ teacher_classes : "assigned"
  classes ||--o{ teacher_classes : "taught by"

  users { uuid id PK
    varchar email UK
    varchar username UK
    text passwordHash
    enum status
    bool mustChangePassword }
  students { uuid id PK
    uuid userId FK,UK
    uuid schoolId FK
    varchar studentCode "UK(schoolId, studentCode)" }
  classes { uuid id PK
    uuid academicYearId FK
    varchar name "UK(academicYearId, name)"
    int gradeLevel
    varchar code UK }
  class_members { uuid id PK
    uuid classId FK
    uuid studentId FK
    enum status "partial UK when ACTIVE" }
```

## 2. Schedule & Attendance

```mermaid
erDiagram
  teachers ||--o{ timetable_entries : teaches
  classes ||--o{ timetable_entries : "scheduled for"
  terms ||--o{ timetable_entries : within
  curriculum_lessons ||--o{ timetable_entries : "planned lesson"
  lesson_plans ||--o{ timetable_entries : "uses plan"
  timetable_entries ||--o| timetable_entries : "rescheduled to"
  timetable_entries ||--o| teaching_journals : "journal"
  timetable_entries ||--o| attendance_sessions : "attendance"
  users ||--o{ calendar_events : owns

  attendance_sessions ||--o{ attendance_records : contains
  students ||--o{ attendance_records : "checked"
  attendance_records ||--o{ attendance_audit_logs : "changes"

  timetable_entries { uuid id PK
    date date
    int period "UK(teacherId,date,period)"
    varchar startTime
    enum status }
  attendance_sessions { uuid id PK
    enum mode
    enum status
    varchar qrTokenHash
    timestamp qrExpiresAt }
  attendance_records { uuid id PK
    enum status "UK(sessionId, studentId)"
    enum method }
```

## 3. Curriculum & Lesson Studio

```mermaid
erDiagram
  teachers ||--o{ curricula : owns
  curricula ||--o{ curricula : "copied to"
  curricula ||--o{ class_curricula : "followed by"
  classes ||--o{ class_curricula : follows
  curricula ||--o{ curriculum_units : contains
  curriculum_units ||--o{ curriculum_lessons : contains
  curriculum_lessons ||--o{ lesson_plans : "planned by"
  teachers ||--o{ lesson_plans : writes
  lesson_plans ||--o{ lesson_activities : "5 phases"
  lesson_plans ||--o{ lesson_plan_versions : snapshots
  lesson_plans ||--o{ lesson_resources : uses
  resources ||--o{ lesson_resources : "used in"
  teachers ||--o{ teaching_journals : writes
```

## 4. Assignment & Grading

```mermaid
erDiagram
  teachers ||--o{ assignments : creates
  teachers ||--o{ questions : "question bank"
  assignments ||--o{ assignment_questions : includes
  questions ||--o{ assignment_questions : "reused in"
  questions ||--o{ question_options : has
  assignments ||--o{ assignment_classes : "given to"
  classes ||--o{ assignment_classes : receives
  assignment_classes ||--o{ submissions : collects
  students ||--o{ submissions : submits
  submissions ||--o{ submission_answers : contains
  questions ||--o{ submission_answers : answers
  submissions ||--o| grades : "graded as"
  submissions ||--o{ feedbacks : "commented"
  practice_exercises ||--o{ assignments : "submitted via"
  files ||--o{ submission_answers : attachment
```

## 5. Library, Notification, AI, Audit

```mermaid
erDiagram
  users ||--o{ resources : owns
  resource_categories ||--o{ resource_categories : parent
  resource_categories ||--o{ resources : groups
  files ||--o{ resources : "file of"
  resources ||--o{ resource_taggings : tagged
  resource_tags ||--o{ resource_taggings : tags
  resources ||--o{ resource_shares : "shared to"
  classes ||--o{ resource_shares : sees

  notifications ||--o{ notification_recipients : "fan-out"
  users ||--o{ notification_recipients : receives

  users ||--o{ ai_conversations : has
  ai_conversations ||--o{ ai_messages : contains
  users ||--o{ ai_usage_logs : consumes
  users ||--o{ audit_logs : "acted"
```

## 6. Giải thích các quan hệ quan trọng

1. **User ↔ Teacher/Student (1–0..1)** — tách *danh tính đăng nhập* khỏi *hồ sơ nghiệp vụ*. Toàn bộ logic xác thực chỉ làm việc với `users`; mọi quan hệ dạy–học trỏ tới `teachers`/`students`. Một user về lý thuyết có thể vừa là teacher vừa là student (không dùng ở MVP).
2. **Class ↔ Student qua `class_members` có lịch sử** — trả lời được câu hỏi "học sinh X học lớp nào vào thời điểm Y", điều kiện cần cho báo cáo điểm danh/kết quả khi có chuyển lớp.
3. **Teacher ↔ Class qua `teacher_classes`** — là *căn cứ phân quyền*: giáo viên chỉ đọc/ghi dữ liệu của lớp có bản ghi `teacher_classes` (chưa `unassignedAt`).
4. **TimetableEntry là trục trung tâm** — tiết dạy nối lớp, bài học dự kiến, giáo án, phiên điểm danh (0..1), nhật ký (0..1). Lesson Workspace = 1 truy vấn theo `timetableEntryId`.
5. **Curriculum → Unit → Lesson** (cây 3 cấp, có `order` unique trong cha) — bài học trong phân phối là đích liên kết cho giáo án, tiết dạy, bài tập và bài thực hành; tiến độ = so sánh bài trong phân phối với tiết `TAUGHT`.
6. **Question ↔ Assignment n–n qua `assignment_questions`** — ngân hàng câu hỏi tái sử dụng; điểm của câu nằm ở bảng nối (cùng câu có thể khác điểm ở bài khác).
7. **Assignment → AssignmentClass → Submission** — bài nộp gắn với *lần giao cho lớp cụ thể*, nên biết chính xác hạn nộp áp dụng và có nộp muộn hay không.
8. **Submission → Grade (1–0..1, có DRAFT/PUBLISHED)** — tách "đã chấm" khỏi "đã công bố"; học sinh chỉ thấy điểm `PUBLISHED`.
