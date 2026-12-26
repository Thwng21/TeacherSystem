<p align="center">
  <a href="https://ttteacher.vercel.app"><img src="docs/assets/banner.svg" alt="TeacherOS, góc dạy học của Thầy Thương. Các cột số bên phải tự sắp xếp bằng thuật toán nổi bọt." width="100%"></a>
</p>

<p align="center">
  <a href="https://ttteacher.vercel.app"><b>Mở trang web</b></a> ·
  <a href="#phần-i-trắc-nghiệm">Làm bài</a> ·
  <a href="#phần-iii-thực-hành">Chạy trên máy</a> ·
  <a href="docs/SETUP.md">Cài đặt đầy đủ</a> ·
  <a href="docs">Tài liệu thiết kế</a>
</p>

**TeacherOS** gom công việc hằng ngày của một giáo viên Tin học vào một trang web: thời khóa biểu, giáo án, đề kiểm tra, điểm danh, sổ điểm, trò chơi ôn bài và liên lạc phụ huynh.

Phần mềm của giáo viên thì phần giới thiệu cũng phải ra dáng. Mời bạn làm bài.

---

<table align="center">
  <tr>
    <td align="center" width="400"><b>GÓC DẠY HỌC CỦA THẦY THƯƠNG</b><br><br><kbd>Mã đề: 101</kbd></td>
    <td align="center" width="400"><b>ĐỀ KIỂM TRA 15 PHÚT</b><br><b>Môn: TeacherOS</b><br><i>(Được mở tài liệu, được hỏi bạn bên cạnh)</i></td>
  </tr>
  <tr>
    <td colspan="2">Họ và tên: ……………………………………………… Lớp: ……………</td>
  </tr>
</table>

## Phần I. Trắc nghiệm

*Chọn đáp án rồi bấm vào dòng "Đáp án" để xem.*

**Câu 1.** 14 giờ, trên bàn là một chồng phiếu trắc nghiệm. Giáo viên nên làm gì?

&nbsp;&nbsp;&nbsp;**A.** Pha cà phê, chấm tới tối &nbsp;&nbsp; **B.** Nhờ lớp trưởng &nbsp;&nbsp; **C.** Giơ camera lên &nbsp;&nbsp; **D.** Cho cả lớp 10

<details>
<summary><b>Đáp án câu 1</b></summary>
<br>

**C.** Camera đọc ô tô, máy tính điểm. Thuật toán xử lý ảnh được viết riêng, chạy ngay trên máy của giáo viên.

<img src="docs/assets/cham-phieu.svg" alt="Hình động: vạch quét đi qua phiếu trả lời, câu đúng khoanh xanh, câu sai khoanh đỏ, rồi hiện điểm" width="100%">

</details>

**Câu 2.** Đề có 4 trang A4, máy photo sắp hết giấy. Cách nào cứu được?

&nbsp;&nbsp;&nbsp;**A.** Bỏ bớt câu khó &nbsp;&nbsp; **B.** Đổi sang khổ ngang 2–3 cột &nbsp;&nbsp; **C.** Đọc đề cho học sinh chép &nbsp;&nbsp; **D.** Hoãn kiểm tra

<details>
<summary><b>Đáp án câu 2</b></summary>
<br>

**B.** Có 6 khổ giấy A4 và A3, từ 1 đến 3 cột. Bấm vào chữ nào sửa chữ đó. Căn đều cả đề bằng một nút, chọn số trang, đầu trang, chân trang, trộn tối đa 24 mã đề rồi in, tải PDF hoặc Word.

![Trình chỉnh đề: khổ A4 ngang 2 cột, câu hỏi căn đều hai bên](docs/assets/de-kiem-tra.webp)

Chưa có đề thì bắt đầu từ một trong 31 mẫu có sẵn.

![Trang tạo đề theo mẫu](docs/assets/mau-de.webp)

</details>

**Câu 3.** 7 giờ 25, cả lớp bắt đầu gà gật. Mở gì lên?

&nbsp;&nbsp;&nbsp;**A.** Cửa sổ &nbsp;&nbsp; **B.** Sổ đầu bài &nbsp;&nbsp; **C.** Một trò chơi thi đấu &nbsp;&nbsp; **D.** Bài hát ru

<details>
<summary><b>Đáp án câu 3</b></summary>
<br>

**C** (A cũng được nửa điểm). Có 16 kiểu trò chơi, từ Lật thẻ trí nhớ đến Đập chuột và Mưa đáp án. 15 kiểu trong số đó chơi trực tiếp được cả lớp.

![Trang chọn mẫu trò chơi](docs/assets/tro-choi.webp)

</details>

**Câu 4.** Dãy `5, 3, 8, 1, 6, 4` trên banner cần bao nhiêu lần đổi chỗ để nổi bọt xếp xong?

&nbsp;&nbsp;&nbsp;**A.** 5 &nbsp;&nbsp; **B.** 6 &nbsp;&nbsp; **C.** 8 &nbsp;&nbsp; **D.** 15

<details>
<summary><b>Đáp án câu 4</b></summary>
<br>

**C.** Số lần đổi chỗ bằng số *cặp nghịch thế*, tức số cặp mà số lớn đứng trước số bé: `5-3` `5-1` `5-4` `3-1` `8-1` `8-6` `8-4` `6-4`. Còn 15 là số lần **so sánh**.

Banner chạy đúng thuật toán này. Trong kho học liệu có 14 thuật toán như vậy, từng dòng Python sáng lên theo từng bước, tự nhập dãy số khác để chạy lại.

![Mô phỏng sắp xếp nổi bọt ở bước 18 trên 38](docs/assets/mo-phong.webp)

</details>

**Câu 5.** Phụ huynh nhắn: "Cháu nhà tôi dạo này học thế nào?" Giáo viên trả lời ra sao?

&nbsp;&nbsp;&nbsp;**A.** "Dạ cũng được" &nbsp;&nbsp; **B.** Gửi một đường dẫn riêng &nbsp;&nbsp; **C.** Chụp sổ điểm cả lớp &nbsp;&nbsp; **D.** Hẹn cuối kỳ

<details>
<summary><b>Đáp án câu 5</b></summary>
<br>

**B.** Phụ huynh mở đường dẫn là thấy điểm, chuyên cần và nhận xét của riêng con mình, không cần tạo tài khoản.

</details>

## Phần II. Đúng – Sai

| Ý | Nội dung |
|:-:|:--|
| a) | Trợ lý AI chấm điểm thay giáo viên |
| b) | Danh sách học sinh gửi cho AI chỉ có mã ẩn danh, không có tên |
| c) | Em nào bí bài mà ngại giơ tay thì bấm **Cần giúp**, giáo viên thấy hàng chờ |
| d) | Sau 9 giờ tối điện thoại giáo viên vẫn phải kêu |

<details>
<summary><b>Đáp án phần II</b></summary>
<br>

- **a) Sai.** AI chỉ viết nháp, không chấm điểm và không nhắn cho ai.
- **b) Đúng.** Mỗi em là một mã, tên thật ở lại hệ thống.
- **c) Đúng.** Hàng chờ xếp theo thứ tự bấm.
- **d) Sai.** Bật giờ yên lặng là xong.

</details>

## Phần III. Thực hành

**Câu 6.** Chạy TeacherOS trên máy của bạn. Cần Node.js 20.11 trở lên và Docker (hoặc PostgreSQL 16 cài sẵn).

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

**Câu 7.** Sửa mã xong, trước khi gửi thì chạy gì?

```bash
npm run typecheck
npm run lint
npm test
```

## Phần IV. Tự luận

**Câu 8.** Trình bày cách hệ thống hoạt động. Vẽ hình minh họa.

```mermaid
flowchart LR
  GV([Giáo viên]) --> W
  HS([Học sinh]) --> W
  VP([Giáo vụ]) --> W
  PH([Phụ huynh, qua đường dẫn riêng]) --> W
  W["apps/web<br/>Next.js 15, React 19"] -->|"/api/v1"| A["apps/api<br/>NestJS 11"]
  A --> D[(PostgreSQL<br/>Prisma)]
  A --> K[(Kho tệp<br/>Supabase Storage)]
  A -.->|tùy chọn| AI[Trợ lý AI]
  S["packages/shared<br/>chấm điểm, trộn đề, đọc phiếu"] --- W
  S --- A
```

Quy tắc chấm điểm và bố cục đề nằm ở `packages/shared`. Web và máy chủ dùng chung một bộ nên không lệch nhau.

<details>
<summary><b>Câu 9. Dữ liệu học sinh được bảo vệ thế nào?</b></summary>

- Mật khẩu băm argon2id. Refresh token chỉ lưu SHA-256, xoay vòng mỗi lần dùng, phát hiện dùng lại thì thu hồi cả chuỗi phiên.
- Khóa tạm tài khoản sau 5 lần sai, giới hạn 5 yêu cầu đăng nhập mỗi phút mỗi IP, thông báo lỗi không tiết lộ tài khoản có tồn tại hay không.
- Mọi endpoint kiểm tra vai trò **và** quan hệ lớp ở backend: giáo viên chỉ thấy lớp mình dạy, học sinh chỉ thấy dữ liệu của mình.
- Nhật ký audit cho thao tác quan trọng, không ghi mật khẩu, token hay dữ liệu cá nhân chi tiết.
- Không có secret nào ở frontend.

</details>

<details>
<summary><b>Câu 10. Tìm mã nguồn ở đâu?</b></summary>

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

<p align="center"><b>------------- HẾT -------------</b><br><sub><i>(Giáo viên coi kiểm tra không giải thích gì thêm)</i></sub></p>

---

## Tài liệu được mang vào phòng thi

| | |
|--:|:--|
| **31** | mẫu đề: tốt nghiệp THPT 2025, kiểm tra định kỳ, IELTS, TOEIC, HSK, VSTEP |
| **48** | mẫu giấy tờ ở trường: giấy mời họp phụ huynh, biên bản, đơn từ, danh sách phòng thi |
| **199** | bài học liệu Tin học, từ lớp 3 đến lớp 12 |
| **4** | khu làm việc: giáo viên, học sinh, giáo vụ, quản trị |

<sub>Ảnh chụp bằng dữ liệu mẫu, không có thông tin học sinh thật.</sub>

<p align="center">
  <img src="apps/web/public/brand/logo-128.png" alt="Logo Thầy Thương" width="72"><br>
  <b>Thầy Thương</b><br>
  <sub>Làm ra để bớt giờ giấy tờ, thêm giờ với học trò.</sub><br><br>
  <sub>Trang 1/1</sub>
</p>
