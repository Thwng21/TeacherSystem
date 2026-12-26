# TeacherOS — Lộ trình triển khai

Nguyên tắc: mỗi phase giao **chức năng chạy được xuyên suốt** (web → api → database), có test, có tài liệu. Không dựng giao diện trước rồi bổ sung nghiệp vụ sau.

Ký hiệu trạng thái: ✅ đã triển khai & kiểm thử · 🟡 đã triển khai, chưa kiểm thử đầy đủ · 🔵 đang triển khai · ⬜ chưa triển khai

## PHASE 1 — FOUNDATION

| Hạng mục | Trạng thái | Ghi chú |
|---|---|---|
| Monorepo (npm workspaces), cấu trúc thư mục | ✅ | |
| Tài liệu thiết kế (7 file `docs/`) | ✅ | |
| Prisma schema toàn hệ thống + migration khởi tạo | 🟡 | Schema hợp lệ, SQL migration đã sinh; cần chạy `migrate deploy` trên DB thật |
| NestJS: config, Prisma, exception filter, validation, Swagger, throttler, helmet, logging | 🟡 | |
| Auth: login GV/HS, refresh xoay vòng, logout, đổi/quên/đặt lại mật khẩu, khóa tạm | 🟡 | Unit test |
| RBAC: `@Roles` + kiểm tra quan hệ lớp | 🟡 | Unit test |
| Trường, năm học, học kỳ | 🟡 | |
| Lớp, học sinh, mã học sinh, cấp tài khoản, import/export Excel, chuyển lớp, ngừng kích hoạt | 🟡 | |
| Dashboard GV/HS (dữ liệu thật) | 🟡 | Phần tiết dạy hiển thị empty state cho đến Phase 2 |
| Next.js: design system, shell (sidebar thu gọn, topbar, mobile), login, teacher/student/admin | 🟡 | typecheck + lint + `next build` (18 route) đạt; chưa chạy nối với API + DB thật |
| Seed dữ liệu khởi tạo (vai trò, trường, năm học, tài khoản thầy Thương) | 🟡 | Không seed học sinh giả |
| Dockerfile, docker-compose, backup script, README | 🟡 | Chưa build image (Docker chưa có trong PATH) |
| E2E test API (`test/core-flows.e2e-spec.ts`) | 🔵 | Đã viết; chưa chạy vì chưa có database |

## PHASE 1.5 — BỔ SUNG (12/12/2026)
- 🟡 Giao diện sư phạm: logo SVG (sách mở + chữ T + đốm sáng), favicon, bảng màu nhấn, sidebar có biểu tượng màu, băng chào kiểu bảng phấn, câu nói giáo dục mỗi ngày, lối tắt thao tác
- 🟡 Lớp học: tên lớp tự do (1–60 ký tự), gắn học kỳ (hoặc cả năm); trùng tên kiểm tra theo năm học + học kỳ, không phân biệt hoa thường (partial unique index)
- 🟡 Trò chơi học tập (`/teacher/games`, `/student/games`): 8 mẫu — Đố vui nhanh, Đúng/Sai, Ghép đôi, Lật thẻ trí nhớ, Giải mã ô chữ, Điền khuyết, Sắp xếp thứ tự, Thẻ ghi nhớ. Soạn + dán nhanh + nội dung mẫu, chơi thử, giao nhiều lớp có hạn, giới hạn lượt, máy chủ tự chấm lại (`packages/shared/src/games.ts`, unit test), bảng điểm + tỉ lệ đúng từng câu + xuất CSV

## PHASE 2 — CORE TEACHING
- 🟡 Timetable: tiết đơn, sinh lịch lặp theo học kỳ (bỏ qua tuần trùng và báo lại), trùng lịch → 409, đổi tiết (giữ lịch sử)/dạy bù/nghỉ/đã dạy, sửa – xóa một tiết/các tuần sau/cả chuỗi; lịch học cho học sinh
- 🟡 Calendar events: họp, dự giờ, kiểm tra, nghỉ, cá nhân
- 🟡 In TKB tuần (trình duyệt); ⬜ xuất PDF/Excel
- ⬜ Curriculum Planner: CRUD, sao chép, tiến độ theo lớp, cảnh báo chậm tiến độ (so `plannedWeek` với tuần hiện tại)
- ⬜ Lesson Studio: editor 5 hoạt động, autosave (debounce 1,5s), phiên bản, mẫu, sao chép, xuất DOCX/PDF
- ⬜ Lesson Workspace: một màn hình cho tiết dạy (giáo án, học liệu, điểm danh, nhật ký)
- ⬜ Teaching Journal
- ⬜ Dashboard: tiết hôm nay, tiết tiếp theo, tiến độ chương trình

## PHASE 3 — CLASSROOM
- ⬜ Điểm danh thủ công; QR (token 32 byte, xoay 30s, hết hạn 45s, hash ở DB, unique theo phiên); Hybrid + xác nhận cuối; audit
- ⬜ Cập nhật thời gian thực cho giáo viên (polling 3s ở MVP; SSE sau)
- ⬜ Ngân hàng câu hỏi 10 dạng; bài tập; giao nhiều lớp; link + QR
- ⬜ Student portal: làm bài, lưu tiến độ, nộp, xem kết quả theo `resultVisibility`
- ⬜ Chấm tự động (choice, T/F, fill, matching, ordering, short answer) + chấm thủ công + nhận xét; xuất Excel

### Bổ sung 12/12/2026 — Bài tập & kiểm tra, Phòng thực hành
- 🟡 Bài tập & kiểm tra (`/teacher/assignments`): kiểm tra trên giấy (nhập điểm, dán cột điểm từ Excel, vắng, nhận xét, **Trả bài**/thu hồi) và bài trực tuyến (6 dạng câu: một/nhiều đáp án, Đúng/Sai 4 ý theo thang 0,1–0,25–0,5–1, điền khuyết, trả lời ngắn, tự luận; nhập đề từ Word; hẹn giờ + tự nộp, tự lưu, đảo câu/phương án, số lần làm, chế độ xem kết quả; chấm tay tự luận; sửa đáp án → chấm lại). Loại đánh giá TX/GK/CK; thống kê, tỉ lệ đúng từng câu; xuất Excel. Unit test `src/assignments/assessment.spec.ts`
- 🟡 Sổ điểm lớp (`/teacher/assignments/gradebook`): mọi bài có điểm, ĐTB theo TT22, xuất Excel
- 🟡 Học sinh: `/student/assignments` (làm bài), `/student/grades` (“Điểm của em” — chỉ thấy điểm sau khi trả bài)
- 🟡 Phòng thực hành (`/teacher/scratch`, `/student/scratch`): bài theo bước + rubric, 5 bài mẫu Scratch lớp 6–9, giao lớp, học sinh đánh dấu bước, nộp link Scratch và/hoặc file (.sb3…, ≤20 MB, lưu ở `STORAGE_DIR`, mặc định `apps/api/uploads`), giáo viên chạy thử dự án nhúng, chấm rubric, trả bài
- Migration `20261212000500_assessments_practice`, `20261212000600_grade_score_nullable`
- 🟡 In đề kiểm tra giấy (`/teacher/assignments/:id/print`): bố cục mẫu sẵn (đơn vị chủ quản, trường, tên đề, môn, lớp, năm học, thời gian, ô điểm/lời phê, phiếu trả lời trắc nghiệm, chia phần I/II/III, dòng kẻ tự luận, HẾT, trang đáp án – hướng dẫn chấm, ký duyệt), tối đa 4 mã đề (đảo câu & phương án, đáp án tương ứng), in/lưu PDF và tải Word; bố cục lưu theo bài (`assignments.paperLayout`, migration `20261212000700_paper_layout`, logic ở `packages/shared/src/exam-layout.ts`)
- 🟡 Kiểm tra bài cũ (`/teacher/oral-check`, mở từ trang Bài tập hoặc ô tiết dạy trong Lịch): 18 trò chọn học sinh (vòng quay, đua vịt, nổ bóng bay, câu cá, gieo xúc xắc số thứ tự, phóng tên lửa, chuyền bom, máy gắp thú, trứng nở, ếch nhảy lá sen, đập chuột chũi, ném phi tiêu, máy gacha, đèn pin trong đêm, tàu về ga, đèn nhảy, máy quay số, lật thẻ; chọn bằng combobox), âm thanh, toàn màn hình, phóng to/thu nhỏ khung trò chơi, chọn thời gian chạy trò chơi (3–30 giây), bỏ em vắng (theo điểm danh), không gọi lại, bấm giờ trả lời, chấm điểm nhanh + nhận xét → lưu vào bài “Kiểm tra miệng” (TX) tự tạo theo lớp + học kỳ, vào sổ điểm và “Điểm của em”

## PHASE 4 — LEARNING RESOURCES
- ⬜ File storage (local/S3), kiểm tra MIME & kích thước
- ⬜ Digital Library: danh mục, thẻ, tìm kiếm, chia sẻ lớp
- ⬜ Scratch Practice Room: bài theo bước, rubric, nộp .sb3/ảnh/link; giáo viên xem & chấm theo rubric
- ⬜ Teaching Studio (trong trình duyệt): trình chiếu, bảng trắng canvas, bút/highlighter/mũi tên/hình tròn, spotlight, zoom, đồng hồ, QR. *Không* điều khiển màn hình ngoài trình duyệt — ghi rõ trong UI.

## PHASE 5 — INTELLIGENCE
- ✅ (13/12/2026) Phân tích học tập: tổng quan mọi lớp (mức TT22, so sánh lớp, học sinh cần quan tâm: ĐTB < 5, điểm giảm, vắng nhiều, thiếu bài) + báo cáo từng lớp (biểu đồ điểm từng bài, chuyên cần 30 buổi), xuất Excel
- ✅ (13/12/2026) Trợ lý AI (Claude, `claude-opus-5-5`, streaming): 6 công cụ (câu hỏi → bài kiểm tra nháp, giáo án 5512, giải thích, nhận xét, thông báo, trò chơi); tên học sinh thay bằng mã [HSxx] trước khi gửi; giới hạn lượt/ngày + ngân sách USD/tháng; lưu hội thoại; tắt khi chưa có `ANTHROPIC_API_KEY`
- ✅ (13/12/2026) Thông báo trong ứng dụng: chuông + trang Thông báo (GV/HS); tự gửi khi giao bài/trò chơi/thực hành, trả điểm, chia sẻ tài liệu; nhắc hạn nộp 24h, tiết dạy hôm nay, bài chờ chấm; GV gửi thông báo cho lớp, xem số em đã đọc, thu hồi
- ✅ Reports xuất Excel (bảng điểm, phân tích lớp) / PDF (đề thi)

### Bổ sung 22/12/2026 — 12 chức năng còn thiếu (migration `20261222000000_teaching_tools`)
- ✅ Kho tệp bền vững trên Supabase Storage (`SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `STORAGE_BUCKET`) và sao lưu: `/admin/backup`
- ✅ Ngân hàng câu hỏi: `/teacher/question-bank`
- ✅ Phiếu trả lời và chấm bằng camera: `/teacher/assignments/:id/sheet`, `/scan`
- ✅ Bảng giảng bài: chiếu phiếu / tờ đề và vẽ trực tiếp lên trên (`draw-board.tsx`)
- ✅ Chữ ký trên tờ đề: ký trực tiếp hoặc tải ảnh, kéo thả, đổi cỡ (`signature.tsx`)
- ✅ (24/12/2026) `/scan`: khung canh khổ A4, tìm học sinh theo mã hoặc tên, hiện số câu đúng; nhận diện ngay trên máy, không dùng AI
- ✅ Nhật ký tiết dạy: `/teacher/journal`
- ✅ Giám sát khi làm bài trực tuyến: thẻ Cài đặt của bài, `/teacher/assignments/:id/monitor`
- ✅ Kênh phụ huynh: `/teacher/parents`, trang công khai `/phu-huynh#mã` (chỉ lưu mã băm, thu hồi được)
- ✅ Sơ đồ chỗ ngồi kèm điểm danh, cộng điểm: `/teacher/seating`
- ✅ Nề nếp, huy hiệu, tổng kết tuần: `/teacher/conduct`, `/student/conduct`
- ✅ Hỏi đáp dưới bài tập: `/teacher/questions`, cuối trang bài tập của học sinh
- ✅ Thông báo đẩy (Web Push): trang Thông báo và Cài đặt; khóa VAPID tự tạo nếu không đặt biến môi trường
- ✅ Chia sẻ đề, trò chơi, giáo án trong trường: `/teacher/shared`

### Bổ sung 23/12/2026
- ✅ Bảng tổng kết điểm cho phụ huynh theo học kỳ và cả năm
- ✅ Sổ điểm lớp chia Học kỳ I / Học kỳ II / Cả năm, Excel mỗi học kỳ một trang tính; quy tắc chung ở `api/src/assignments/term-grades.ts` (dùng cho cả bảng phụ huynh)
- ✅ Màn hình Vào tiết: `/teacher/lesson` (tự mở tiết đang dạy), `/teacher/lesson/:id`; nháp nhật ký ở `api/src/journal/lesson-draft.ts`
- ✅ Chia nhóm trong màn hình Vào tiết (trộn đều, ngẫu nhiên, cùng sức học), chiếu lên bảng, cộng điểm cả nhóm; lưu ở `system_settings` khóa `grp:<lớp>:<giáo viên>`
- ✅ Học sinh bấm “Cần giúp” trong giờ học; hàng chờ giữ trong bộ nhớ API (`api/src/classroom/help-queue.ts`), chạy nhiều máy chủ thì phải chuyển sang kho chung

### Bổ sung 26/12/2026: bàn làm việc của giáo vụ (migration `20261226000000_office_desk`, chỉ thêm bảng mới)
- ✅ Dạy thay `/office/cover`: ghi giáo viên nghỉ, gợi ý người rảnh, báo người dạy thay, tổng hợp tiết. Người dạy thay điểm danh được đúng tiết đó (`assertCanMark` trong `attendance.service.ts`)
- ✅ Đơn xin nghỉ học `/office/leaves`: trang Điểm danh điền sẵn vắng có phép
- ✅ Sổ văn bản đến, đi, cấp giấy `/office/documents`
- ✅ Thu hồ sơ `/office/collections`
- ✅ Sĩ số, độ tuổi, sổ chuyển đi và chuyển đến `/office/numbers`
- Kiểm thử: `apps/api/test/office-desk.e2e-spec.ts`

## PHASE 6 — PRODUCTION
- 🟨 (13/12/2026) Security review & dependency audit — đã sửa: đặt lại mật khẩu nguyên tử (chống dùng token 2 lần), production mặc định phải duyệt đăng ký, CSP + HSTS cho web, chống CSV injection, giới hạn giải nén file Word (zip bomb), nâng puppeteer-core 26. Còn lại: các cảnh báo npm audit cần nâng phiên bản lớn (Prisma 7, Next 16, ExcelJS) — chỉ ảnh hưởng công cụ build/đường mã không dùng
- ⬜ Hiệu năng: EXPLAIN các truy vấn chính, cache
- ⬜ E2E đầy đủ 5 flow (Playwright)
- ✅ (22/12/2026) Sao lưu tự động hằng ngày, tải về, kiểm tra tệp, khôi phục vào database trống (đã thử: dữ liệu giống hệt)
- ⬜ Triển khai VPS + HTTPS, giám sát
- ⬜ Job dọn dữ liệu theo chính sách lưu trữ
