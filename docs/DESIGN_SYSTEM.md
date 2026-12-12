# TeacherOS — Design System

**Định hướng:** *Academic Editorial Workspace* — cảm giác của một cuốn sổ tay giáo án được biên tập cẩn thận, đặt trong một công cụ làm việc hiện đại. Ấm, rõ ràng, nghiêm túc nhưng gần gũi.

Nguồn token: [`apps/web/src/app/globals.css`](../apps/web/src/app/globals.css) (Tailwind v4 `@theme`). Component: `apps/web/src/components/ui/`.

## 1. Nguyên tắc

1. **Ruled, not boxed.** Ưu tiên đường kẻ mảnh (hairline) và khoảng trắng để phân nhóm, giống trang sổ. Hạn chế card lồng card. Card chỉ dùng khi khối nội dung là một đối tượng độc lập có thể thao tác.
2. **Một màu nhấn tại một thời điểm.** Navy là bản sắc; teal/amber/red chỉ mang nghĩa trạng thái, không trang trí.
3. **Chữ trước, đồ họa sau.** Phân cấp bằng typography; icon chỉ để hỗ trợ nhận diện.
4. **Bố cục theo nghiệp vụ.** Dashboard dạng "trang nhật trình" (timeline hôm nay + cột việc cần làm); danh sách học sinh dạng bảng sổ; lịch dạng lưới tiết. Không một layout cho mọi trang.
5. **Đọc được trên máy chiếu phòng học.** Tương phản ≥ 4.5:1 cho chữ thường; chữ thân tối thiểu 14px; trạng thái không chỉ dựa vào màu (luôn có nhãn chữ).

## 2. Màu

| Token | Hex | Dùng cho |
|---|---|---|
| `navy-950` | `#0B1626` | Sidebar nền |
| `navy-900` | `#12213A` | Tiêu đề, nút chính |
| `navy-800` | `#1B2E4D` | Hover nút chính |
| `navy-700` | `#2A4166` | Liên kết đang chọn trên nền sáng |
| `navy-100` | `#E3E8F0` | Nền chọn nhạt |
| `ivory-50` | `#FCFAF5` | Nền trang |
| `ivory-100` | `#F6F1E7` | Nền vùng phụ, hàng bảng hover |
| `ivory-200` | `#ECE4D3` | Đường kẻ, viền |
| `ivory-300` | `#DCD0B8` | Viền nhấn |
| `ink` | `#1C2433` | Chữ chính (14.6:1 trên ivory-50) |
| `slate-600` | `#4D5869` | Chữ phụ (7.0:1) |
| `slate-500` | `#6B7586` | Metadata (4.7:1) |
| `teal-700` / `teal-50` | `#25685F` / `#E5F0EE` | Hoàn thành, có mặt, hoạt động |
| `amber-700` / `amber-50` | `#94600F` / `#FAF0DC` | Nhắc việc, sắp đến hạn, đi muộn |
| `red-700` / `red-50` | `#A23A33` / `#F8E5E2` | Lỗi, vắng không phép, ngừng kích hoạt |

Không gradient. Không tím. Bóng đổ chỉ một mức (`shadow-paper`: `0 1px 0 #ECE4D3, 0 8px 24px -12px rgba(18,33,58,.18)`) cho popover/dialog.

## 3. Typography

| Vai trò | Font | Kích thước / dòng | Trọng lượng |
|---|---|---|---|
| Display (lời chào dashboard) | **Source Serif 4** | 34/40 | 600 |
| Page title | Source Serif 4 | 26/32 | 600 |
| Section title | Be Vietnam Pro | 15/22, chữ hoa nhỏ `tracking-wide` | 600 |
| Card title | Be Vietnam Pro | 16/24 | 600 |
| Body | Be Vietnam Pro | 14/22 | 400 |
| Caption | Be Vietnam Pro | 13/18 | 400 |
| Metadata / số liệu | Be Vietnam Pro `tabular-nums` | 12/16 | 500 |

Cả hai font đều có subset `vietnamese` (Google Fonts, tự host qua `next/font`). Serif chỉ dùng cho tiêu đề trang và lời chào — "giọng học thuật" có kiểm soát.

## 4. Không gian & hình khối

- Lưới 4px. Khoảng cách chuẩn: 4, 8, 12, 16, 24, 32, 48.
- Bo góc: **2px** (input, nút, badge), **4px** (card, dialog). Không dùng bo tròn lớn.
- Chiều rộng nội dung tối đa 1280px; sidebar 248px / thu gọn 64px.

## 5. Component

| Component | Ghi chú |
|---|---|
| `Button` | `primary` (navy), `secondary` (viền ivory-300), `ghost`, `danger`; kích thước `sm/md`; trạng thái `loading` khóa nút |
| `Input`, `Select`, `Textarea`, `Field` | Nhãn trên, mô tả, thông báo lỗi `aria-describedby` |
| `Badge` | `neutral`, `positive`, `warning`, `critical` — luôn kèm chữ |
| `Table` | Đường kẻ ngang mảnh, header chữ hoa nhỏ, số liệu `tabular-nums` |
| `Dialog`, `ConfirmDialog` | `<dialog>` gốc, focus trap, Esc để đóng |
| `EmptyState` | Tiêu đề + mô tả + đúng một hành động tiếp theo |
| `ErrorState`, `Skeleton` | Mọi truy vấn dữ liệu có đủ 3 trạng thái |
| `PageHeader` | Eyebrow (breadcrumb ngắn), tiêu đề serif, mô tả, hành động |
| `SectionRule` | Tiêu đề section chữ hoa nhỏ + đường kẻ kéo dài |
| `Toast` | sonner, đặt góc dưới phải |

## 6. Bản sắc cá nhân

- Wordmark: **Teacher**OS (serif "Teacher", sans "OS"), dòng phụ *Teaching Workspace of Thầy Thương*.
- Dấu ấn: "monogram" chữ **T** trong ô vuông viền mảnh — dùng làm logo, favicon.
- Khu vực nhận diện ở chân sidebar: avatar chữ cái, tên hiển thị, chức danh — không biến dashboard thành trang cá nhân.
- Lời chào dashboard theo buổi: *"Chào buổi sáng, thầy Thương."* + câu hỏi phụ *"Hôm nay thầy có những tiết dạy nào?"* + ngày tháng đầy đủ tiếng Việt.

## 7. Trạng thái nghiệp vụ → màu

| Ngữ cảnh | positive | warning | critical | neutral |
|---|---|---|---|---|
| Tài khoản | Đang hoạt động | Phải đổi mật khẩu | Ngừng kích hoạt / bị khóa | — |
| Tiết dạy | Đã dạy | Sắp diễn ra | Nghỉ | Đã lên lịch |
| Điểm danh | Có mặt | Đi muộn | Vắng không phép | Vắng có phép |
| Bài tập | Đã chấm | Sắp đến hạn | Quá hạn | Bản nháp |

## 8. Khả năng tiếp cận

- Điều hướng bàn phím đầy đủ; `focus-visible` viền navy 2px + offset.
- Landmark `nav`, `main`, `header`; `aria-current="page"` cho mục sidebar đang chọn.
- Icon trang trí `aria-hidden`; nút chỉ có icon có `aria-label`.
- Tôn trọng `prefers-reduced-motion`.
