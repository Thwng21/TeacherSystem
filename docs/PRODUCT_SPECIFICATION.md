# TeacherOS — Đặc tả sản phẩm

> **TeacherOS** · *Teaching Workspace of Thầy Thương*
> Personal Teaching Management Platform cho giáo viên Tin học THCS/THPT.

Trạng thái tài liệu: v0.1 (12/12/2026) — Phase 1 đang triển khai.

---

## 1. Vấn đề cần giải quyết

Công việc của một giáo viên Tin học đang nằm rải rác ở nhiều nơi: thời khóa biểu giấy hoặc file Excel, giáo án Word, slide PowerPoint, nhóm Zalo lớp, Google Form làm bài kiểm tra, sổ điểm danh, link Scratch… Mỗi tiết dạy đòi hỏi giáo viên tự nối các mảnh này lại.

TeacherOS gom chúng thành **một không gian làm việc xoay quanh tiết dạy**:

```
TRƯỚC GIỜ DẠY  →  TRONG GIỜ DẠY  →  SAU GIỜ DẠY
lịch, giáo án,     điểm danh, trình    nhật ký, giao bài,
học liệu, bài tập  chiếu, công cụ,     chấm, phân tích,
                   thực hành Scratch   chuẩn bị tiết sau
```

Đơn vị trung tâm của sản phẩm là **tiết dạy (TimetableEntry)**. Mọi thứ khác — giáo án, điểm danh, bài tập, nhật ký — đều gắn vào nó. Mở một tiết dạy là mở **Lesson Workspace**: toàn bộ những gì cần cho tiết đó, ở một chỗ.

## 2. Người dùng

| Vai trò | Ai | Mục tiêu chính |
|---|---|---|
| `TEACHER` | Thầy Thương (người dùng chính), sau này là giáo viên khác | Chuẩn bị, dạy, đánh giá với ít thao tác lặp nhất |
| `STUDENT` | Học sinh các lớp thầy dạy (lớp 6–12, đa số là trẻ vị thành niên) | Biết hôm nay học gì, làm và nộp bài, xem kết quả của mình |
| `SYSTEM_ADMIN` | Thầy Thương kiêm nhiệm ở giai đoạn đầu | Quản lý năm học, tài khoản, cấu hình, nhật ký hệ thống |

Một tài khoản có thể có nhiều vai trò (thầy Thương = `SYSTEM_ADMIN` + `TEACHER`).

## 3. Phạm vi phiên bản đầu (MVP)

Phục vụ **một giáo viên** và **các lớp do giáo viên đó trực tiếp giảng dạy** tại **một trường**. Kiến trúc dữ liệu đã có `School`, `Teacher`, `TeacherClass` để mở rộng ra nhiều giáo viên/nhiều trường mà không phải thiết kế lại.

**Không thuộc phạm vi MVP:** phụ huynh, tin nhắn hai chiều, thanh toán, sổ điểm chính thức của trường, ứng dụng di động native, tích hợp hệ thống quản lý của Sở/Bộ.

> TeacherOS là công cụ hỗ trợ cá nhân, **không thay thế** sổ điểm điện tử hoặc hồ sơ chính thức của nhà trường.

## 4. Phân hệ chức năng

| # | Phân hệ | Phase | Mô tả ngắn |
|---|---|---|---|
| 01 | Dashboard | 1 (khung) → 2,3 (dữ liệu tiết dạy, bài tập) | Lời chào, lịch hôm nay, tiết tiếp theo, việc cần làm |
| 02 | Teaching Schedule | 2 | TKB tuần/ngày, lịch họp/dự giờ/kiểm tra/nghỉ, dạy bù, đổi tiết, xuất PDF/Excel |
| 03 | Curriculum Planner | 2 | Phân phối chương trình lớp 6–12, sao chép năm trước, so sánh kế hoạch–thực tế |
| 04 | Lesson Studio | 2 | Giáo án 5 hoạt động (CV 5512), tự lưu, phiên bản, mẫu, xuất DOCX/PDF |
| 05 | Classroom Management | **1** | Lớp, học sinh, mã học sinh, tài khoản, import/export Excel, chuyển lớp |
| 06 | Attendance | 3 | Điểm danh thủ công / QR có hạn / kết hợp, lịch sử thay đổi |
| 07 | Quiz & Assignment | 3 | 10 dạng câu hỏi, ngân hàng câu hỏi, chấm tự động + thủ công |
| 08 | Digital Library | 4 | Kho học liệu theo khối và chủ đề, thẻ, chia sẻ cho lớp |
| 09 | Teaching Studio | 4 | Trình chiếu, bảng trắng, bút, spotlight, đồng hồ, QR (trong phạm vi trình duyệt) |
| 10 | Scratch Practice Room | 4 | Bài thực hành theo bước, tiêu chí đánh giá, nộp file .sb3 / ảnh |
| 11 | Analytics | 5 | Chỉ số thật từ PostgreSQL: điểm, hoàn thành, vắng, câu sai nhiều |
| 12 | AI Teaching Assistant | 5 | Gợi ý giáo án/câu hỏi/hoạt động — giáo viên duyệt trước khi dùng |
| 13 | Reports & Notifications | 5 | Báo cáo xuất file, thông báo trong ứng dụng |

## 5. Các luồng nghiệp vụ bắt buộc

1. **Tạo lớp** — tạo lớp → nhập danh sách → sinh mã học sinh → cấp tài khoản → gán giáo viên → học sinh đăng nhập. *(Phase 1)*
2. **Lên lịch dạy** — mở TKB → tạo tiết → chọn lớp → chọn bài → liên kết giáo án → lưu. *(Phase 2)*
3. **Thực hiện tiết học** — mở tiết → Lesson Workspace → điểm danh → mở giáo án → trình chiếu → giao bài → kết thúc → nhật ký. *(Phase 2–3)*
4. **Học sinh làm bài** — đăng nhập → xem bài → làm → nộp → giáo viên được thông báo → chấm → học sinh xem kết quả (nếu được phép). *(Phase 3)*
5. **Theo dõi tiến độ** — chọn lớp → điểm danh → kết quả → học sinh cần hỗ trợ → tiến độ chương trình → xuất báo cáo. *(Phase 5)*

## 6. Quyết định nghiệp vụ và giả định

Những điểm prompt chưa nêu rõ được giả định như sau (có thể thay đổi):

| # | Giả định | Lý do |
|---|---|---|
| A1 | **Mã học sinh** sinh tự động dạng `{MÃ_TRƯỜNG}{YY}{NNNN}`, vd `THCS26` + `0001` → `THCS260001`. YY = năm bắt đầu năm học. Giáo viên có thể nhập mã có sẵn của trường khi import. | Duy nhất, dễ đọc chính tả cho học sinh nhỏ tuổi, không chứa thông tin cá nhân. |
| A2 | Học sinh đăng nhập bằng **mã học sinh + mật khẩu**. Mã lớp chỉ để hiển thị/xác định lớp, không tham gia xác thực. | Theo yêu cầu bảo mật. |
| A3 | Mật khẩu ban đầu của học sinh do hệ thống sinh ngẫu nhiên (10 ký tự, bỏ ký tự dễ nhầm `0/O/1/l/I`), **chỉ hiển thị một lần** cho giáo viên (phiếu tài khoản để in/tải). Lần đăng nhập đầu học sinh **bắt buộc đổi mật khẩu**. | Không lưu plaintext; giáo viên vẫn có cách phát tài khoản cho lớp. |
| A4 | Học sinh quên mật khẩu → **giáo viên đặt lại** (sinh mật khẩu tạm mới). Giáo viên quên mật khẩu → **link đặt lại qua email** (token 30 phút, dùng một lần). Ở môi trường dev chưa cấu hình SMTP, link được ghi ra log server. | Học sinh THCS thường không có email riêng. |
| A5 | Khóa tài khoản 15 phút sau 5 lần đăng nhập sai liên tiếp, kèm rate-limit theo IP. | Chống dò mật khẩu mã học sinh (mã học sinh dễ đoán). |
| A6 | Dữ liệu học sinh tối thiểu: họ tên, mã học sinh, ngày sinh (không bắt buộc), giới tính (không bắt buộc), lớp. Từ 25/12/2026, theo yêu cầu của giáo viên, thêm liên hệ gia đình (không bắt buộc): tên, quan hệ, số điện thoại phụ huynh, số điện thoại học sinh, địa chỉ; lưu ở bảng riêng `student_contacts`, chỉ giáo viên của lớp và quản trị viên xem được. **Không** thu thập CCCD. | Nguyên tắc tối thiểu hóa dữ liệu (Nghị định 13/2023/NĐ-CP về bảo vệ dữ liệu cá nhân; dữ liệu trẻ em). |
| A7 | Chuyển lớp **không xóa lịch sử**: bản ghi `ClassMember` cũ chuyển `TRANSFERRED`, tạo bản ghi mới ở lớp đích. | Giữ được lịch sử điểm danh/bài nộp theo lớp cũ. |
| A8 | "Ngừng kích hoạt" tài khoản = `status = INACTIVE` + thu hồi mọi refresh token. Không xóa cứng dữ liệu học tập. | Đảo ngược được, an toàn. |
| A9 | Giáo viên chỉ thấy lớp mình được phân công (`TeacherClass`); `SYSTEM_ADMIN` thấy tất cả. Giáo viên được tạo lớp và tự động được gán làm giáo viên bộ môn của lớp đó. | Phạm vi MVP: thầy Thương vừa quản trị vừa dạy. |
| A10 | Khối lớp hỗ trợ 6–12; môn mặc định "Tin học" nhưng lưu dạng chuỗi, không hardcode. | Mở rộng môn khác sau này. |
| A11 | Múi giờ mặc định `Asia/Ho_Chi_Minh`; ngày tiết học lưu kiểu `DATE`, giờ lưu `HH:mm`. | Trường học vận hành theo giờ địa phương. |
| A12 | Phiên đăng nhập: access token JWT 15 phút (trong bộ nhớ trình duyệt), refresh token opaque 7 ngày (cookie `httpOnly`, xoay vòng mỗi lần dùng). | Cân bằng bảo mật và trải nghiệm trên máy tính phòng máy dùng chung. |

## 7. Nguyên tắc sản phẩm

- **Không dữ liệu giả.** Mọi con số trên màn hình đến từ PostgreSQL. Khi chưa có dữ liệu → empty state có hướng dẫn hành động tiếp theo.
- **Không nút chết.** Phân hệ chưa triển khai hiển thị rõ "Sắp có — Phase N", không có liên kết giả.
- **AI là trợ lý, không phải người quyết định.** AI không sửa điểm, không kết luận kỷ luật, không xuất bản nội dung khi giáo viên chưa duyệt.
- **Riêng tư theo mặc định.** Học sinh chỉ thấy dữ liệu của chính mình; học liệu và giáo án mặc định ở chế độ riêng tư.
- **Trung thực về giới hạn kỹ thuật.** Ví dụ: web không thể điều khiển toàn bộ màn hình máy tính; TeacherOS không tự chạy/chấm file Scratch.

## 8. Tiêu chí hoàn thành của mỗi chức năng

Một chức năng chỉ được coi là "hoàn thành" khi:
1. Có API NestJS với kiểm tra quyền ở backend.
2. Có dữ liệu thật trong PostgreSQL qua Prisma migration.
3. Có màn hình với loading / empty / error state.
4. Có test (unit cho nghiệp vụ, e2e cho luồng chính).
5. Đã chạy thử xuyên suốt web → api → database.
