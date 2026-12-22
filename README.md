# TeacherOS

**Teaching Workspace of Thầy Thương** — nền tảng quản lý dạy học cá nhân cho giáo viên Tin học THCS/THPT: lịch dạy, chương trình, giáo án, lớp học, điểm danh, bài tập, học liệu và báo cáo trong một nơi.

| Thành phần | Công nghệ |
|---|---|
| `apps/web` | Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS 4, React Hook Form + Zod, TanStack Query, Zustand, Lucide |
| `apps/api` | NestJS 11, REST `/api/v1`, JWT + refresh token xoay vòng, RBAC, Swagger |
| Database | PostgreSQL 16+ · Prisma ORM + Prisma Migrate |
| `packages/shared` | Hằng số, kiểu dữ liệu, quy tắc mật khẩu dùng chung web ↔ api |

Tài liệu thiết kế nằm trong [`docs/`](docs): đặc tả sản phẩm, kiến trúc, thiết kế CSDL, ERD, API, lộ trình, design system. Trạng thái từng phase: [`docs/IMPLEMENTATION_ROADMAP.md`](docs/IMPLEMENTATION_ROADMAP.md).

---

## 1. Yêu cầu

- Node.js ≥ 20.11 (khuyến nghị 22 LTS), npm 10+
- PostgreSQL 16+ — **một trong hai cách**:
  - Docker Desktop: `docker compose up -d postgres` (cổng **5433**), hoặc
  - PostgreSQL cài sẵn trên máy (cổng 5432)

## 2. Cài đặt lần đầu

```bash
npm install
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env.local
```

### 2a. Chuẩn bị database

**Dùng Docker:** `docker compose up -d postgres` — giữ nguyên `DATABASE_URL` mẫu.

**Dùng PostgreSQL cài sẵn** — đăng nhập `psql` bằng tài khoản quản trị của thầy rồi tạo user/database riêng cho TeacherOS (không dùng tài khoản `postgres` cho ứng dụng):

```sql
CREATE ROLE teacheros LOGIN PASSWORD 'đặt-mật-khẩu-mạnh';
CREATE DATABASE teacheros OWNER teacheros;
ALTER DATABASE teacheros SET timezone TO 'Asia/Ho_Chi_Minh';
-- Chỉ cần cho `prisma migrate dev` (shadow database) ở môi trường phát triển:
ALTER ROLE teacheros CREATEDB;
```

Sau đó sửa `apps/api/.env`:

```
DATABASE_URL=postgresql://teacheros:đặt-mật-khẩu-mạnh@localhost:5432/teacheros?schema=public
```

### 2b. Cấu hình bắt buộc trong `apps/api/.env`

- `JWT_ACCESS_SECRET` — sinh chuỗi ngẫu nhiên:
  `node -e "console.log(require('crypto').randomBytes(48).toString('base64url'))"`
- `REGISTRATION_ENABLED=true` — giáo viên tự đăng ký tại `/register` và dùng được ngay. **Người đăng ký đầu tiên** là Giáo viên + Quản trị; những người sau chỉ là Giáo viên (chỉ thấy lớp của mình). Đặt `false` để tắt tự đăng ký.
- `REGISTRATION_REQUIRES_APPROVAL=false` — đặt `true` nếu muốn tài khoản mới phải được quản trị duyệt (Quản trị → Tài khoản → lọc "Chờ duyệt").
- (Tùy chọn) `SEED_TEACHER_EMAIL`, `SEED_TEACHER_PASSWORD` — tạo sẵn tài khoản quản trị khi seed, dùng khi tắt tự đăng ký.
- `SEED_SCHOOL_CODE` — mã trường, là tiền tố của mã học sinh (vd. `THCS` → `THCS260001`). Không đổi sau khi đã có học sinh.

### 2c. Tạo bảng và dữ liệu khởi tạo

```bash
npm run build -w @teacheros/shared
npm run db:generate
npm run db:deploy     # áp dụng migration trong apps/api/prisma/migrations
npm run db:seed       # vai trò, trường, năm học + 2 học kỳ, danh mục thư viện
```

Seed chạy lại nhiều lần được (idempotent) và **không** tạo học sinh giả.

## 3. Chạy phát triển

```bash
npm run dev:api   # http://localhost:4000  ·  Swagger: http://localhost:4000/api/docs
npm run dev:web   # http://localhost:3000
```

Trình duyệt chỉ làm việc với `localhost:3000`; Next.js chuyển tiếp `/api/v1/*` sang API (không có nghiệp vụ trong Next.js). Cookie refresh token là httpOnly, first-party.

Luồng dùng thử đầu tiên:
1. Mở `/register`, tạo tài khoản đầu tiên (thành quản trị, vào thẳng dashboard).
2. **Lớp học → Tạo lớp** → mở lớp → **Nhập Excel** (tải file mẫu trong hộp thoại) hoặc **Thêm học sinh**.
3. In **phiếu tài khoản** (mã học sinh + mật khẩu tạm, chỉ hiển thị một lần).
4. Học sinh đăng nhập ở tab **Học sinh** bằng mã học sinh → bị yêu cầu đổi mật khẩu → vào cổng học sinh.

## 4. Kiểm tra chất lượng

```bash
npm run typecheck
npm run lint
npm test            # unit test API
npm run test:e2e    # cần DATABASE_URL trỏ tới một database TEST riêng (test sẽ ghi dữ liệu)
npm run build
```

## 5. Triển khai production (một VPS)

```bash
# apps/api/.env: NODE_ENV=production, JWT_ACCESS_SECRET thật, WEB_ORIGIN=https://ten-mien-cua-thay,
#                SWAGGER_ENABLED=false, SMTP_URL để gửi email đặt lại mật khẩu
docker compose --profile app up -d --build
docker compose exec api npx prisma migrate deploy
docker compose exec api npm run prisma:seed        # chỉ lần đầu
```

- Đặt reverse proxy có HTTPS (Caddy/Nginx) trước cổng 3000. Ở production cookie refresh có cờ `Secure`, nên **bắt buộc HTTPS**. Nếu chỉ thử compose trên máy qua `http://localhost`, đặt `COOKIE_SECURE=false`.
- Có thêm reverse proxy phía trước web thì tăng `TRUST_PROXY` cho khớp số hop, để rate limit đăng nhập thấy IP thật.
- Không mở cổng 4000 và 5433 ra Internet.

## 6. Sao lưu

**Tự động (khuyên dùng).** Đặt `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `STORAGE_BUCKET` trên máy chủ API (bucket để Private):

- Ảnh đề, bài nộp, học liệu được lưu lên Supabase Storage thay cho đĩa máy chủ (đĩa của Render mất sau mỗi lần triển khai).
- Ở production, database được sao lưu mỗi 24 giờ vào thư mục `backups/` của bucket, giữ 14 bản mới nhất, mỗi bản được đọc lại để kiểm tra.
- Trang **Quản trị → Sao lưu & kho tệp**: sao lưu ngay, kiểm tra, tải về máy, chuyển tệp cũ từ đĩa lên đám mây.

Khôi phục vào một database **trống** (database đang có tài khoản sẽ bị từ chối), chạy trong `apps/api`:

```bash
DATABASE_URL="postgresql://<database-mới>" DIRECT_URL="postgresql://<database-mới>" npx prisma migrate deploy
RESTORE_DATABASE_URL="postgresql://<database-mới>" node dist/backup/restore-cli.js teacheros-YYYYMMDD-HHMMSS.ndjson.gz
# Chỉ kiểm tra tệp, không ghi gì:
node dist/backup/restore-cli.js teacheros-YYYYMMDD-HHMMSS.ndjson.gz --check
```

Bản sao lưu không gồm phiên đăng nhập (mọi người đăng nhập lại sau khi khôi phục) và không gồm nội dung tệp trong kho.

**Thủ công bằng pg_dump** (máy có cài PostgreSQL client):

```bash
DATABASE_URL=postgresql://... ./infrastructure/scripts/backup.sh ./backups
pg_restore --clean --if-exists --no-owner -d "postgresql://..." backups/teacheros-YYYYMMDD-HHMMSS.dump
```

Mỗi tháng nên tải một bản về máy: bản trên đám mây nằm cùng dự án Supabase với database.

## 7. Cấu trúc

```
teacheros/
├─ apps/
│  ├─ api/            NestJS — src/<module>/{dto,*.service,*.controller,*.module}, prisma/
│  └─ web/            Next.js — src/app (route), src/features (theo nghiệp vụ), src/components (UI dùng chung)
├─ packages/shared/   hằng số & kiểu dùng chung
├─ infrastructure/    docker/ (Dockerfile, init SQL), scripts/backup.sh
├─ docs/              tài liệu thiết kế
└─ docker-compose.yml
```

## 8. Bảo mật — tóm tắt

- Mật khẩu băm argon2id; refresh token chỉ lưu SHA-256, xoay vòng mỗi lần dùng, phát hiện dùng lại → thu hồi cả chuỗi phiên.
- Khóa tạm tài khoản sau 5 lần sai, giới hạn 5 yêu cầu đăng nhập/phút/IP, thông báo lỗi không tiết lộ tài khoản có tồn tại hay không.
- Mọi endpoint kiểm tra vai trò **và** quan hệ lớp ở backend (giáo viên chỉ thấy lớp được phân công; học sinh chỉ thấy dữ liệu của mình).
- Nhật ký audit cho thao tác quan trọng, không ghi mật khẩu/token/dữ liệu cá nhân chi tiết.
- Không có secret nào ở frontend.
