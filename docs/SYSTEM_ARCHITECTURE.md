# TeacherOS — Kiến trúc hệ thống

## 1. Tổng quan

```
┌──────────────────────────┐        ┌───────────────────────────┐        ┌──────────────┐
│  Trình duyệt             │        │  apps/api  (NestJS 11)    │        │ PostgreSQL   │
│  apps/web (Next.js 15)   │ HTTPS  │  /api/v1/*  REST + Swagger│ Prisma │ 17/18        │
│  App Router, React 19    ├───────►│  Auth · RBAC · Nghiệp vụ  ├───────►│ schema public│
│  TanStack Query, Zustand │        │  Audit · Rate limit       │        └──────────────┘
└──────────┬───────────────┘        └──────────┬────────────────┘
           │ Next rewrites /api/v1/* ──────────┘  (cùng origin → cookie refresh first-party)
```

- **Frontend (`apps/web`)** chỉ hiển thị và gọi API. Không có nghiệp vụ trong Next.js API Routes. Next.js `rewrites` chỉ *proxy* `/api/v1/*` sang NestJS để trình duyệt thấy một origin duy nhất (cookie `httpOnly` an toàn, không cần CORS phức tạp).
- **Backend (`apps/api`)** là nguồn sự thật duy nhất cho xác thực, phân quyền và nghiệp vụ. Có thể chạy độc lập, phục vụ client khác (app di động sau này).
- **Database**: PostgreSQL, truy cập độc quyền qua Prisma; migration bằng Prisma Migrate (+ SQL bổ sung cho partial index).

## 2. Cấu trúc monorepo

```
teacheros/
├── apps/
│   ├── api/                 NestJS — REST API /api/v1
│   │   ├── prisma/          schema.prisma, migrations/, seed.ts
│   │   ├── src/             module theo nghiệp vụ (xem §4)
│   │   └── test/            e2e (supertest)
│   └── web/                 Next.js App Router
│       └── src/
│           ├── app/         route: (auth)/login, teacher/, student/, admin/
│           ├── components/  ui/ (design system), layout/ (shell, sidebar, topbar)
│           ├── features/    auth, dashboard, classes, students, admin, …
│           ├── hooks/ lib/ services/ types/
├── packages/
│   └── shared/              enum, hằng số, kiểu DTO dùng chung (build ra CommonJS)
├── infrastructure/
│   └── docker/              Dockerfile api/web, script backup, init SQL
├── docs/                    tài liệu thiết kế (thư mục này)
├── docker-compose.yml       postgres (dev) + profile "app" chạy full stack
└── README.md
```

Công cụ: **npm workspaces** (đi kèm Node, không cần cài thêm). Node ≥ 20.11.

## 3. Phiên bản công nghệ (đã chốt)

| Lớp | Công nghệ | Phiên bản |
|---|---|---|
| Web | Next.js (App Router), React, TypeScript | 15.5, 19.1, 5.8 |
| Style | Tailwind CSS v4 (CSS-first `@theme`) | 4.1 |
| Form | React Hook Form + Zod + @hookform/resolvers | 7 / 4 / 5 |
| Server state | TanStack Query | 5 |
| UI state | Zustand (chỉ: phiên đăng nhập trong bộ nhớ, trạng thái sidebar) | 5 |
| Chart | Recharts | 3 |
| Icon | lucide-react | — |
| API | NestJS, class-validator, @nestjs/swagger, @nestjs/throttler | 11 |
| Auth | @nestjs/jwt + passport-jwt, argon2id | — |
| ORM | Prisma Client + Prisma Migrate | 6.19 |
| DB | PostgreSQL | ≥ 15 (dev: 17 trong Docker hoặc 18 cài sẵn) |

Chọn các major ổn định đã được kiểm chứng (Next 15, Nest 11, Prisma 6) thay vì bản major mới nhất để giảm rủi ro thay đổi API trong MVP.

## 4. Backend — module

Mỗi module: `*.module.ts`, `*.controller.ts`, `*.service.ts`, `dto/`, test `*.spec.ts`.

| Module | Trách nhiệm | Phase |
|---|---|---|
| `prisma` | `PrismaService` (global), helper transaction | 1 |
| `common` | Guards (`JwtAuthGuard`, `RolesGuard`), decorators (`@Public`, `@Roles`, `@CurrentUser`), `AllExceptionsFilter`, pagination DTO, logging interceptor | 1 |
| `auth` | Đăng nhập GV (email) / HS (mã HS), refresh xoay vòng, logout, đổi mật khẩu, quên/đặt lại mật khẩu, khóa tạm | 1 |
| `users` | Tài khoản, hồ sơ, vai trò (admin) | 1 |
| `schools`, `academic-years` | Trường, năm học, học kỳ | 1 |
| `teachers` | Hồ sơ giáo viên, phân công lớp | 1 |
| `classes` | Lớp, mã lớp, thành viên, phân công giáo viên, import/export Excel | 1 |
| `students` | Học sinh, sinh mã, cấp/đặt lại mật khẩu, chuyển lớp, ngừng kích hoạt | 1 |
| `dashboard` | Tổng hợp dữ liệu cho dashboard GV/HS | 1 |
| `audit` | Ghi & tra cứu nhật ký thao tác | 1 |
| `timetable`, `curriculum`, `lesson-plans`, `teaching-journal` | Phase 2 |
| `attendance`, `assignments`, `questions`, `submissions`, `grades` | Phase 3 |
| `library`, `scratch`, `files` | Phase 4 |
| `analytics`, `ai`, `notifications`, `reports` | Phase 5 |

### 4.1 Pipeline xử lý request

```
Request
 → helmet, cookie-parser, CORS (allowlist)
 → ThrottlerGuard (global, giới hạn chặt hơn cho /auth/*)
 → JwtAuthGuard (global; bỏ qua route @Public)
 → RolesGuard (@Roles(...)) — role lấy từ DB qua JWT `sub`, KHÔNG từ body/header client
 → ValidationPipe (whitelist, forbidNonWhitelisted, transform)
 → Controller → Service (kiểm tra quyền theo quan hệ: GV–lớp, HS–chính mình)
 → Prisma ($transaction khi ghi nhiều bảng)
 → AllExceptionsFilter → JSON lỗi chuẩn {statusCode, error, message, path, timestamp, requestId}
```

### 4.2 Phân quyền hai lớp

1. **RBAC theo vai trò** (`@Roles('TEACHER','SYSTEM_ADMIN')`) — chặn sớm ở guard.
2. **Kiểm tra theo quan hệ** (resource-level) ở service: `AccessService.assertTeacherOfClass(user, classId)`, học sinh chỉ truy cập bản ghi có `studentId = chính mình`. `SYSTEM_ADMIN` vượt qua kiểm tra quan hệ.

Vai trò trong JWT chỉ dùng để tối ưu; mỗi request, guard nạp lại user (status, roles) từ DB → tài khoản bị khóa/ngừng kích hoạt mất quyền ngay, không đợi token hết hạn.

### 4.3 Xác thực

- **Access token**: JWT HS256, 15 phút, payload `{sub, roles, typ:"access"}`. Gửi qua header `Authorization: Bearer`. Web giữ trong bộ nhớ (Zustand), không lưu `localStorage`.
- **Refresh token**: 48 byte ngẫu nhiên (base64url), lưu **SHA-256** trong `refresh_tokens`, cookie `tos_rt` `httpOnly; SameSite=Lax; Path=/api/v1/auth; Secure (production)`. Hạn 7 ngày.
- **Xoay vòng**: mỗi lần `/auth/refresh` thu hồi token cũ, cấp token mới cùng `familyId`. Nếu một token **đã bị thu hồi** được dùng lại → coi là bị đánh cắp → thu hồi toàn bộ family.
- **Logout**: thu hồi token hiện tại; "đăng xuất mọi thiết bị" thu hồi mọi token của user.
- **Mật khẩu**: argon2id (memoryCost 19 MiB, timeCost 2 — mức khuyến nghị OWASP).
- **Chống dò**: throttler 5 req/phút/IP cho `/auth/login*`; khóa tài khoản 15 phút sau 5 lần sai; thông báo lỗi chung "Thông tin đăng nhập không đúng" (không tiết lộ tài khoản có tồn tại).

## 5. Frontend

- **Route group**: `/login` (công khai), `/teacher/*`, `/student/*`, `/admin/*` — mỗi khu vực một `layout.tsx` với shell riêng và guard phía client theo vai trò (guard thật nằm ở API).
- **Phiên đăng nhập**: khi tải trang, `AuthProvider` gọi `POST /auth/refresh` (cookie) để lấy access token; `apiClient` tự refresh một lần khi gặp 401 rồi thử lại.
- **Dữ liệu**: TanStack Query cho mọi dữ liệu server (cache, loading/error); mutation → `invalidateQueries`.
- **Form**: React Hook Form + Zod schema (thông báo lỗi tiếng Việt).
- **Phản hồi**: toast (sonner), `ConfirmDialog` cho thao tác quan trọng (ngừng kích hoạt, đặt lại mật khẩu, chuyển lớp).
- **Design system**: token trong `globals.css` (`@theme`), component trong `components/ui` — xem `DESIGN_SYSTEM.md`.

## 6. Lưu trữ file (Phase 3–4)

Interface `StorageService` với 2 driver: `local` (thư mục `uploads/`, dev) và `s3` (S3-compatible: MinIO, Cloudflare R2… cho production). Metadata ở bảng `files`; tải xuống qua endpoint có kiểm tra quyền, không public bucket.

## 7. AI (Phase 5)

Interface `AiProvider { complete(messages, opts) }` với adapter cho từng nhà cung cấp; API key chỉ ở `apps/api/.env`. Mọi lần gọi ghi `ai_usage_logs`; hạn mức theo ngày/người dùng cấu hình trong `system_settings`. AI chỉ trả về **bản nháp** — không có đường code nào từ module `ai` ghi vào `grades` hay thay đổi trạng thái xuất bản.

## 8. Quan sát & vận hành

- Log JSON có `requestId`; không log body chứa mật khẩu/token; không log họ tên học sinh.
- `GET /api/v1/health` kiểm tra DB.
- Backup: `infrastructure/docker/backup.sh` (pg_dump định kỳ, giữ 14 bản). Xem `README.md` → Production.

## 9. Triển khai production (tóm tắt)

1 VPS (2 vCPU/4 GB đủ cho một trường) chạy Docker Compose: `postgres`, `api`, `web`, reverse proxy (Caddy/Nginx) cấp HTTPS. Chỉ mở cổng 80/443. Chi tiết ở `README.md`.
