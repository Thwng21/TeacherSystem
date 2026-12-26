<p align="center">
  <a href="https://ttteacher.vercel.app"><img src="docs/assets/banner.svg" alt="TeacherOS, góc dạy học của Thầy Thương. Các cột số bên phải tự sắp xếp bằng thuật toán nổi bọt." width="100%"></a>
</p>

<p align="center">
  <a href="https://ttteacher.vercel.app"><b>Mở trang web</b></a> ·
  <a href="#một-ngày-đi-dạy">Một ngày đi dạy</a> ·
  <a href="#chạy-thử-trên-máy">Chạy thử</a> ·
  <a href="docs/SETUP.md">Cài đặt đầy đủ</a> ·
  <a href="docs">Tài liệu thiết kế</a>
</p>

<p align="center">
  <img alt="Next.js 15" src="https://img.shields.io/badge/Next.js-15-12213a">
  <img alt="React 19" src="https://img.shields.io/badge/React-19-12213a">
  <img alt="NestJS 11" src="https://img.shields.io/badge/NestJS-11-12213a">
  <img alt="PostgreSQL 16" src="https://img.shields.io/badge/PostgreSQL-16-12213a">
  <img alt="TypeScript" src="https://img.shields.io/badge/TypeScript-5-0fb3d3">
</p>

TeacherOS là phần mềm quản lý dạy học làm cho công việc hằng ngày của một giáo viên Tin học. Nó gom thời khóa biểu, giáo án, đề kiểm tra, điểm danh, sổ điểm, trò chơi ôn bài và liên lạc phụ huynh vào một chỗ.

Mấy cột số trên banner không phải hình trang trí. Đó là thuật toán sắp xếp nổi bọt đang chạy từng bước, cùng thuật toán với mô phỏng trong kho học liệu.

## Một ngày đi dạy

| Giờ | Việc của giáo viên | TeacherOS làm gì |
|:--|:--|:--|
| **06:45** | Hôm nay dạy lớp nào? | Trang tổng quan hiện các tiết trong ngày và tiết sắp tới |
| **07:00** | Vào lớp | Màn hình **Vào tiết**: nhắc bài tiết trước, điểm danh ngay trên sơ đồ chỗ ngồi, quay tên kiểm tra bài cũ |
| **07:25** | Cả lớp bắt đầu buồn ngủ | Mở một trò chơi thi đấu, cả lớp cùng chơi trực tiếp |
| **07:40** | Có em bí bài mà ngại giơ tay | Em bấm **Cần giúp**, giáo viên thấy hàng chờ theo thứ tự |
| **10:00** | Ra đề giữa kỳ | Chọn mẫu, trộn tối đa 24 mã đề, in khổ dọc hoặc ngang 2–3 cột |
| **14:00** | Chấm một chồng phiếu trắc nghiệm | Giơ camera lên từng phiếu, máy đọc ô tô và tính điểm |
| **20:00** | Phụ huynh hỏi tình hình của con | Gửi một đường dẫn riêng, mở ra là thấy điểm, chuyên cần, nhận xét |
| **21:00** | Nghỉ | Bật **giờ yên lặng**, điện thoại thôi báo |

## Xem thử

**Sửa đề ngay trên tờ giấy.** Bấm vào chữ nào sửa chữ đó. Chọn khổ A4 hoặc A3, 1 đến 3 cột, rồi in, tải PDF hoặc tải Word.

![Trình chỉnh bố cục đề, đang chọn khổ A4 ngang 3 cột](docs/assets/de-kiem-tra.webp)

**Nhìn thấy thuật toán chạy.** Từng dòng Python sáng lên cùng lúc với cột số đang được so sánh. Tự nhập dãy số khác rồi chạy lại.

![Mô phỏng sắp xếp nổi bọt ở bước 18 trên 38](docs/assets/mo-phong.webp)

<details>
<summary><b>Thêm ảnh: trò chơi học tập và mẫu đề</b></summary>
<br>

![Trang chọn mẫu trò chơi](docs/assets/tro-choi.webp)

![Trang tạo đề theo mẫu](docs/assets/mau-de.webp)

</details>

<sub>Ảnh chụp bằng dữ liệu mẫu, không có thông tin học sinh thật.</sub>

## Vài con số

| | |
|--:|:--|
| **16** | kiểu trò chơi, từ Lật thẻ trí nhớ đến Đập chuột và Mưa đáp án; 15 kiểu chơi trực tiếp cả lớp được |
| **31** | mẫu đề: tốt nghiệp THPT 2025, kiểm tra định kỳ, IELTS, TOEIC, HSK, VSTEP |
| **48** | mẫu giấy tờ ở trường: giấy mời họp phụ huynh, biên bản, đơn từ, danh sách phòng thi |
| **199** | bài học liệu Tin học, từ lớp 3 đến lớp 12 |
| **14** | thuật toán có mô phỏng từng bước kèm mã Python |
| **4** | khu làm việc: giáo viên, học sinh, giáo vụ, quản trị |

## Đố vui trước khi đọc tiếp

Dãy `5, 3, 8, 1, 6, 4` trên banner cần **bao nhiêu lần đổi chỗ** để xếp xong?

<details>
<summary>Xem đáp án</summary>
<br>

**8 lần.** Số lần đổi chỗ của nổi bọt đúng bằng số *cặp nghịch thế*, tức số cặp mà số lớn đứng trước số bé:

`5-3` `5-1` `5-4` `3-1` `8-1` `8-6` `8-4` `6-4`

Chưa tin thì chạy thử:

```python
a = [5, 3, 8, 1, 6, 4]
dem = 0
for i in range(len(a) - 1):
    for j in range(len(a) - 1 - i):
        if a[j] > a[j + 1]:
            a[j], a[j + 1] = a[j + 1], a[j]
            dem += 1
print(a, dem)
```

</details>

## Bên trong

```mermaid
flowchart LR
  GV([Giáo viên]) --> W
  HS([Học sinh]) --> W
  VP([Giáo vụ]) --> W
  PH([Phụ huynh, qua đường dẫn riêng]) --> W
  W["apps/web<br/>Next.js, React"] -->|"/api/v1"| A["apps/api<br/>NestJS"]
  A --> D[(PostgreSQL<br/>Prisma)]
  A --> K[(Kho tệp<br/>Supabase Storage)]
  A -.->|tùy chọn| AI[Trợ lý AI]
  S["packages/shared<br/>chấm điểm, trộn đề, đọc phiếu"] --- W
  S --- A
```

Những lựa chọn đáng nói:

- **Chấm phiếu bằng camera chạy trên máy của giáo viên.** Phần đọc ô tô là thuật toán xử lý ảnh tự viết trong `packages/shared`, không dùng AI.
- **Một bộ luật cho cả hai phía.** Quy tắc chấm điểm và bố cục đề nằm ở `packages/shared`, web và máy chủ dùng chung nên không lệch nhau.
- **Trợ lý AI chỉ viết nháp.** Danh sách học sinh gửi cho AI được thay bằng mã ẩn danh. AI không chấm điểm và không nhắn cho ai.
- **Quyền được kiểm tra ở máy chủ.** Giáo viên chỉ thấy lớp mình dạy, học sinh chỉ thấy dữ liệu của mình.

<details>
<summary><b>Bảo mật, nói kỹ hơn</b></summary>

- Mật khẩu băm argon2id. Refresh token chỉ lưu SHA-256, xoay vòng mỗi lần dùng, phát hiện dùng lại thì thu hồi cả chuỗi phiên.
- Khóa tạm tài khoản sau 5 lần sai, giới hạn 5 yêu cầu đăng nhập mỗi phút mỗi IP, thông báo lỗi không tiết lộ tài khoản có tồn tại hay không.
- Mọi endpoint kiểm tra vai trò **và** quan hệ lớp ở backend.
- Nhật ký audit cho thao tác quan trọng, không ghi mật khẩu, token hay dữ liệu cá nhân chi tiết.
- Không có secret nào ở frontend.

</details>

<details>
<summary><b>Cấu trúc thư mục</b></summary>

```
teacheros/
├─ apps/
│  ├─ api/            NestJS: src/<module>, prisma/
│  └─ web/            Next.js: src/app (route), src/features (theo nghiệp vụ), src/components (UI dùng chung)
├─ packages/shared/   quy tắc, hằng số và kiểu dùng chung
├─ infrastructure/    docker/ (Dockerfile, init SQL), scripts/backup.sh
├─ docs/              cài đặt, tài liệu thiết kế, ảnh
└─ docker-compose.yml
```

</details>

## Chạy thử trên máy

Cần Node.js 20.11 trở lên và Docker (hoặc PostgreSQL 16 cài sẵn).

```bash
npm install
cp apps/api/.env.example apps/api/.env
cp apps/web/.env.example apps/web/.env.local
docker compose up -d postgres
```

Mở `apps/api/.env`, điền `JWT_ACCESS_SECRET` bằng một chuỗi ngẫu nhiên, rồi:

```bash
npm run build -w @teacheros/shared
npm run db:generate
npm run db:deploy
npm run db:seed

npm run dev:api   # cửa sổ 1, http://localhost:4000
npm run dev:web   # cửa sổ 2, http://localhost:3000
```

Vào `http://localhost:3000/register`. Người đăng ký đầu tiên trở thành quản trị viên.

Dùng PostgreSQL cài sẵn, đưa lên máy chủ, sao lưu và khôi phục: xem [docs/SETUP.md](docs/SETUP.md).

## Kiểm tra trước khi gửi mã

```bash
npm run typecheck
npm run lint
npm test
```

---

<p align="center">
  <img src="apps/web/public/brand/logo-128.png" alt="Logo Thầy Thương" width="72"><br>
  <b>Thầy Thương</b><br>
  <sub>Làm ra để bớt giờ giấy tờ, thêm giờ với học trò.</sub>
</p>
