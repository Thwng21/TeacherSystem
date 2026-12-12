# TeacherOS — Đặc tả API

- Base URL: `/api/v1` (dev: `http://localhost:4000/api/v1`, qua web: `http://localhost:3000/api/v1`)
- Tài liệu tương tác (Swagger/OpenAPI): `http://localhost:4000/api/docs` (tắt ở production trừ khi `SWAGGER_ENABLED=true`)
- Định dạng: JSON, UTF-8. Ngày `YYYY-MM-DD`, thời điểm ISO-8601 UTC.
- Xác thực: `Authorization: Bearer <accessToken>`; refresh token ở cookie `tos_rt` (httpOnly).

## 1. Quy ước chung

### Phân trang, lọc, sắp xếp
`GET ...?page=1&pageSize=20&search=...&sortBy=createdAt&sortOrder=desc`

```json
{ "items": [ ... ], "meta": { "page": 1, "pageSize": 20, "total": 134, "totalPages": 7 } }
```
`pageSize` tối đa 100. `sortBy` chỉ nhận các trường được liệt kê cho từng endpoint (whitelist).

### Lỗi
```json
{ "statusCode": 403, "error": "Forbidden", "message": "Bạn không có quyền truy cập lớp này",
  "path": "/api/v1/classes/…", "timestamp": "2026-12-12T02:00:00.000Z", "requestId": "…" }
```
Lỗi validation: `statusCode 400`, `message` là mảng thông điệp theo trường.

| Mã | Khi nào |
|---|---|
| 400 | DTO không hợp lệ |
| 401 | Thiếu/hết hạn access token; sai thông tin đăng nhập |
| 403 | Không đủ vai trò hoặc không có quan hệ với tài nguyên |
| 404 | Không tồn tại **hoặc** không được phép biết là tồn tại |
| 409 | Vi phạm unique (tên lớp trùng, mã học sinh trùng…) |
| 423 | Tài khoản đang bị khóa tạm |
| 429 | Vượt rate limit |

### Ký hiệu quyền
`PUB` công khai · `ANY` đã đăng nhập · `T` TEACHER · `S` STUDENT · `A` SYSTEM_ADMIN · `T*` giáo viên **được phân công** lớp đó (A luôn được).

## 2. Phase 1 — đã triển khai

### Health
| Method | Path | Quyền | Mô tả |
|---|---|---|---|
| GET | `/health` | PUB | `{status:"ok", db:"up"}` |

### Auth
| Method | Path | Quyền | Body | Kết quả |
|---|---|---|---|---|
| POST | `/auth/login/teacher` | PUB (5/phút/IP) | `{email, password}` | `{accessToken, expiresIn, user}` + cookie |
| POST | `/auth/login/student` | PUB (5/phút/IP) | `{studentCode, password}` | như trên |
| POST | `/auth/refresh` | PUB (cookie) | — | token mới, xoay vòng refresh |
| POST | `/auth/logout` | PUB (cookie) | — | 204, thu hồi refresh hiện tại |
| POST | `/auth/logout-all` | ANY | — | 204, thu hồi mọi refresh |
| GET | `/auth/me` | ANY | — | `SessionUser` |
| POST | `/auth/change-password` | ANY | `{currentPassword, newPassword}` | 204; thu hồi refresh khác |
| POST | `/auth/forgot-password` | PUB (3/phút/IP) | `{email}` | 202 luôn luôn (không lộ email tồn tại) |
| POST | `/auth/reset-password` | PUB | `{token, newPassword}` | 204 |
| GET | `/auth/registration` | PUB | — | `{enabled, firstAccount, requiresApproval}` |
| POST | `/auth/register/teacher` | PUB (3/phút) | `{fullName, email, password}` | 201 `{pending:false, accessToken, user}` + cookie (tài khoản đầu tiên là quản trị, sau đó là giáo viên); `{pending:true, message}` chỉ khi bật `REGISTRATION_REQUIRES_APPROVAL`; 409 email trùng; 403 khi tắt đăng ký |
| PATCH | `/users/me/email` | TEACHER/ADMIN | `{email, currentPassword}` | SessionUser; 400 sai mật khẩu; 409 email trùng |

`SessionUser`:
```json
{ "id": "uuid", "email": "thuong@…", "username": null, "roles": ["SYSTEM_ADMIN","TEACHER"],
  "mustChangePassword": false, "fullName": "Thương", "displayName": "Thầy Thương",
  "title": "Giáo viên Tin học", "avatarUrl": null,
  "teacherId": "uuid|null", "studentId": "uuid|null", "schoolId": "uuid|null" }
```
Mật khẩu mới: 8–72 ký tự, có chữ và số.

### Users & profile
| Method | Path | Quyền | Mô tả |
|---|---|---|---|
| GET | `/users` | A | Lọc `role`, `status`, `search`; sort `createdAt|email|lastLoginAt` |
| POST | `/users/teachers` | A | Tạo giáo viên `{email, fullName, password, schoolId, makeAdmin?}` |
| PATCH | `/users/:id/status` | A | `{status: ACTIVE|INACTIVE}` (thu hồi phiên khi INACTIVE) |
| PATCH | `/users/me/profile` | ANY | `{fullName?, displayName?, title?, bio?, phone?}` (học sinh chỉ sửa `displayName`) |

### Schools & academic years
| Method | Path | Quyền | Mô tả |
|---|---|---|---|
| GET | `/schools` | A,T | Danh sách trường (T: trường của mình) |
| POST | `/schools` | A | `{code, name, address?}` |
| PATCH | `/schools/:id` | A | |
| GET | `/academic-years` | A,T | `?schoolId`; kèm `terms` |
| POST | `/academic-years` | A | `{schoolId, name, startDate, endDate, isCurrent?, terms?: [{name, order, startDate, endDate}]}` |
| PATCH | `/academic-years/:id` | A | |
| POST | `/academic-years/:id/set-current` | A | transaction: bỏ cờ năm khác |

### Teachers
| Method | Path | Quyền | Mô tả |
|---|---|---|---|
| GET | `/teachers` | A,T | Danh sách giáo viên (để phân công) |

### Classes
| Method | Path | Quyền | Mô tả |
|---|---|---|---|
| GET | `/classes` | A,T | T chỉ thấy lớp được phân công. Lọc `academicYearId`, `gradeLevel`, `search` |
| POST | `/classes` | A,T | `{academicYearId, name, gradeLevel(6–12), room?, description?}`; GV tạo → tự gán SUBJECT_TEACHER |
| GET | `/classes/:id` | T* | Chi tiết + giáo viên + sĩ số |
| PATCH | `/classes/:id` | T* | |
| DELETE | `/classes/:id` | A | Soft delete |
| GET | `/classes/:id/students` | T* | `?search&status` |
| POST | `/classes/:id/students` | T* | Thêm 1 học sinh → `{student, credential}` |
| POST | `/classes/:id/students/import` | T* | multipart `file` (.xlsx), `?dryRun=true` để xem trước; trả `{created, errors[], credentials[]}` |
| GET | `/classes/:id/students/import-template` | T* | File mẫu .xlsx |
| GET | `/classes/:id/students/export` | T* | Danh sách lớp .xlsx (không có mật khẩu) |
| POST | `/classes/:id/credentials` | T* | Cấp lại mật khẩu hàng loạt `{studentIds?: uuid[], onlyNeverLoggedIn?: boolean}` → `credentials[]` |
| POST | `/classes/:id/teachers` | A | `{teacherId, role}` |
| DELETE | `/classes/:id/teachers/:teacherClassId` | A | Gỡ phân công (đặt `unassignedAt`) |

`credential` = `{studentId, studentCode, fullName, temporaryPassword}` — **chỉ trả về một lần**, không lưu.

### Students
| Method | Path | Quyền | Mô tả |
|---|---|---|---|
| GET | `/students` | A,T | T: học sinh thuộc lớp được phân công; lọc `classId`, `status`, `search` |
| GET | `/students/me` | S | Hồ sơ + lớp đang học của chính mình |
| GET | `/students/:id` | T* (qua lớp) | Chi tiết + lịch sử lớp |
| PATCH | `/students/:id` | T* | `{fullName?, dateOfBirth?, gender?}` |
| POST | `/students/:id/reset-password` | T* | → `credential` |
| POST | `/students/:id/transfer` | T* (cả 2 lớp) | `{fromClassId, toClassId}` |
| POST | `/students/:id/deactivate` | T* | Ngừng kích hoạt + thu hồi phiên |
| POST | `/students/:id/activate` | T* | |

### Dashboard
| Method | Path | Quyền | Mô tả |
|---|---|---|---|
| GET | `/dashboard/teacher` | T | Lời chào, năm học hiện hành, lớp + sĩ số, tiết hôm nay & tiết tiếp theo (từ `timetable_entries`), hoạt động gần đây |
| GET | `/dashboard/student` | S | Lớp của tôi, lịch hôm nay của lớp, giáo viên |

### Audit
| Method | Path | Quyền | Mô tả |
|---|---|---|---|
| GET | `/audit-logs` | A | Lọc `action`, `entityType`, `actorId`, `from`, `to` |

## 3. Các phase sau — dự kiến (chưa triển khai)

| Nhóm | Endpoint chính |
|---|---|
| Timetable (P2) | `GET/POST /timetable`, `POST /timetable/series` (sinh lịch lặp), `PATCH /timetable/:id`, `POST /timetable/:id/reschedule`, `GET /timetable/:id/workspace`, `GET /timetable/export?format=pdf|xlsx`, `GET/POST /calendar-events` |
| Curriculum (P2) | `GET/POST /curricula`, `POST /curricula/:id/copy`, `.../units`, `.../lessons`, `GET /curricula/:id/progress?classId` |
| Lesson plans (P2) | `GET/POST /lesson-plans`, `PATCH /lesson-plans/:id` (autosave), `POST /lesson-plans/:id/versions`, `POST /lesson-plans/:id/copy`, `GET /lesson-plans/:id/export?format=docx|pdf` |
| Journal (P2) | `PUT /timetable/:id/journal` |
| Attendance (P3) | `POST /attendance/sessions`, `POST /attendance/sessions/:id/qr` (xoay token), `POST /attendance/check-in` (S, `{token}`), `PUT /attendance/sessions/:id/records`, `POST /attendance/sessions/:id/finalize`, `GET /attendance/reports` |
| Assignments (P3) | `/questions`, `/assignments`, `/assignments/:id/publish`, `/assignments/:id/start` (S), `/submissions/:id/answers`, `/submissions/:id/submit`, `/submissions/:id/grade`, `/grades/:id/publish`, `/assignments/:id/export` |
| Library (P4) | `/resources`, `/resources/:id/download`, `/resource-categories`, `/resource-tags` |
| Scratch (P4) | `/practices`, `/practices/:id/assign` |
| Analytics (P5) | `/analytics/classes/:id/overview`, `/analytics/students/:id`, `/analytics/questions/most-missed` |
| AI (P5) | `/ai/conversations`, `/ai/conversations/:id/messages`, `/ai/usage` |
| Notifications (P5) | `/notifications`, `/notifications/:id/read`, `/notifications/read-all` |
