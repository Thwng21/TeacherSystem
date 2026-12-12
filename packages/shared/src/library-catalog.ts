/**
 * Danh mục bài học Tin học lớp 3 → 12 theo Chương trình GDPT 2018 (bộ sách “Kết nối tri thức với cuộc sống”).
 * Số bài và cách chia học kỳ có thể lệch một chút giữa các bộ sách (Cánh Diều, Chân trời sáng tạo) và theo
 * phân phối chương trình của từng trường — giáo viên đối chiếu với kế hoạch dạy học của mình.
 * Mỗi bài: nội dung chính + nhiệm vụ cần giao cho học sinh; bài lập trình/thuật toán kèm mô phỏng từng bước (algo-sim.ts).
 */

export const LIB_TOPICS = {
  A: 'Máy tính và cộng đồng',
  B: 'Mạng máy tính và Internet',
  C: 'Tổ chức lưu trữ, tìm kiếm và trao đổi thông tin',
  D: 'Đạo đức, pháp luật và văn hoá trong môi trường số',
  E: 'Ứng dụng tin học',
  F: 'Giải quyết vấn đề với sự trợ giúp của máy tính',
  G: 'Hướng nghiệp với tin học',
} as const;
export type LibTopic = keyof typeof LIB_TOPICS;

export type LibLevel = 'TH' | 'THCS' | 'THPT';
export const LIB_LEVELS: { id: LibLevel; name: string; grades: number[] }[] = [
  { id: 'TH', name: 'Tiểu học', grades: [3, 4, 5] },
  { id: 'THCS', name: 'THCS', grades: [6, 7, 8, 9] },
  { id: 'THPT', name: 'THPT', grades: [10, 11, 12] },
];
export const levelOfGrade = (g: number): LibLevel => (g <= 5 ? 'TH' : g <= 9 ? 'THCS' : 'THPT');

export interface LibSample {
  lang: 'python' | 'html' | 'sql';
  code: string;
}

export interface LibLesson {
  /** khoá cố định, ví dụ "tin7-bai16" — dùng khi giao bài cho lớp */
  slug: string;
  grade: number;
  level: LibLevel;
  term: 1 | 2;
  topic: LibTopic;
  /** "16", "8a"… ; rỗng = bài theo định hướng không đánh số chung */
  no: string;
  title: string;
  summary: string;
  /** Nội dung/nhiệm vụ giao cho học sinh */
  tasks: string[];
  /** id mô phỏng trong ALGO_SIMS */
  sims: string[];
  sample?: LibSample;
  /** ghi chú định hướng (THPT): KHMT / ICT */
  track?: string;
}

type Row = [no: string, topic: LibTopic, title: string, summary: string, tasks: string[], sims?: string[], sample?: LibSample, track?: string];

const lessons: LibLesson[] = [];
/** split: bài có số ≤ split thuộc học kỳ 1 */
function grade(g: number, split: number, rows: Row[]) {
  for (const [no, topic, title, summary, tasks, sims = [], sample, track] of rows) {
    const n = parseInt(no, 10);
    lessons.push({
      slug: `tin${g}-${no ? `bai${no.toLowerCase()}` : title.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40)}`,
      grade: g,
      level: levelOfGrade(g),
      term: Number.isFinite(n) && n <= split ? 1 : 2,
      topic,
      no,
      title,
      summary,
      tasks,
      sims,
      sample,
      track,
    });
  }
}

// ─────────────────────────────── TIỂU HỌC ───────────────────────────────
grade(3, 9, [
  ['1', 'A', 'Thông tin và xử lí thông tin', 'Nhận biết thông tin quanh em và cách con người tiếp nhận, xử lí thông tin.', ['Kể 3 thông tin em nhận được hằng ngày (nhìn, nghe…) và em đã làm gì sau khi nhận thông tin đó.']],
  ['2', 'A', 'Máy tính – những người bạn mới', 'Các bộ phận chính của máy tính: màn hình, thân máy, bàn phím, chuột.', ['Chỉ và gọi đúng tên các bộ phận của máy tính trong phòng máy.', 'Nêu tác dụng của từng bộ phận.']],
  ['3', 'A', 'Làm việc với máy tính', 'Tư thế ngồi đúng, bật/tắt máy đúng cách, an toàn điện.', ['Thực hiện đúng trình tự bật và tắt máy tính.', 'Ngồi đúng tư thế khi làm việc với máy tính.']],
  ['4', 'A', 'Tập gõ bàn phím', 'Khu vực phím, hàng phím cơ sở và cách đặt tay.', ['Luyện gõ hàng phím cơ sở bằng phần mềm luyện gõ trong 10 phút.']],
  ['5', 'A', 'Sử dụng chuột máy tính', 'Các thao tác di chuyển, nháy, nháy đúp, kéo thả chuột.', ['Hoàn thành trò chơi luyện chuột ở mức 1 và 2.']],
  ['6', 'B', 'Khám phá thông tin trên Internet', 'Internet có nhiều thông tin bổ ích; xem tin, video phù hợp lứa tuổi.', ['Cùng bố mẹ tìm một video học tập phù hợp và kể lại nội dung.']],
  ['7', 'C', 'Sắp xếp để dễ tìm', 'Sắp xếp đồ vật, thông tin theo thứ tự giúp tìm kiếm nhanh hơn — ý tưởng đầu tiên của thuật toán sắp xếp.', ['Sắp xếp 5 cuốn sách theo chiều cao, so sánh thời gian tìm một cuốn trước và sau khi xếp.', 'Xem mô phỏng máy tính sắp xếp dãy số.'], ['bubble-sort', 'linear-search']],
  ['8', 'C', 'Làm quen với thư mục', 'Thư mục giúp sắp xếp tệp gọn gàng, dễ tìm.', ['Tạo thư mục mang tên em trong máy tính, mở và đóng thư mục.']],
  ['9', 'D', 'Lưu trữ, trao đổi và bảo vệ thông tin của em và gia đình', 'Giữ bí mật thông tin cá nhân, không chia sẻ với người lạ.', ['Liệt kê những thông tin cá nhân không được chia sẻ lên mạng.']],
  ['10', 'E', 'Trình chiếu đơn giản', 'Làm quen phần mềm trình chiếu, tạo trang chiếu có tiêu đề.', ['Tạo bài trình chiếu 2 trang giới thiệu bản thân.']],
  ['11', 'E', 'Bài trình chiếu của em', 'Thêm hình ảnh, chọn bố cục trang chiếu.', ['Hoàn thiện bài trình chiếu “Gia đình em” có ít nhất 1 hình ảnh.']],
  ['12', 'E', 'Tìm hiểu về thế giới tự nhiên', 'Dùng phần mềm học tập để khám phá thế giới tự nhiên.', ['Khám phá phần mềm, ghi lại 2 điều thú vị em học được.']],
  ['13', 'E', 'Luyện tập sử dụng chuột qua trò chơi', 'Luyện kĩ năng dùng chuột bằng phần mềm trò chơi.', ['Chơi trò chơi luyện chuột và ghi điểm cao nhất của em.']],
  ['14', 'F', 'Em thực hiện công việc như thế nào', 'Chia công việc thành các bước thực hiện lần lượt (tuần tự).', ['Viết các bước đánh răng / pha nước chanh theo đúng thứ tự.']],
  ['15', 'F', 'Công việc được thực hiện theo điều kiện', 'Có việc chỉ làm khi điều kiện xảy ra: “Nếu … thì …”.', ['Nêu 3 ví dụ “Nếu … thì …” trong cuộc sống hằng ngày.', 'Xem mô phỏng máy tính chọn nhánh theo điều kiện.'], ['if-even-odd']],
  ['16', 'F', 'Công việc của em và sự trợ giúp của máy tính', 'Máy tính giúp em làm việc nhanh và chính xác hơn.', ['Kể một công việc em có thể nhờ máy tính trợ giúp.']],
]);

grade(4, 8, [
  ['1', 'A', 'Phần cứng và phần mềm', 'Phân biệt phần cứng (thiết bị) và phần mềm (chương trình).', ['Phân loại 8 thẻ tên thành nhóm phần cứng và phần mềm.']],
  ['2', 'A', 'Gõ bàn phím đúng cách', 'Đặt tay và gõ phím bằng 10 ngón.', ['Luyện gõ 10 ngón hàng phím trên và hàng phím dưới.']],
  ['3', 'B', 'Thông tin trên trang web', 'Trang web chứa chữ, hình ảnh, âm thanh, siêu liên kết.', ['Mở một trang web học tập, chỉ ra siêu liên kết và nháy vào thử.']],
  ['4', 'C', 'Tìm kiếm thông tin trên Internet', 'Dùng máy tìm kiếm với từ khoá phù hợp.', ['Tìm thông tin về một loài vật em thích bằng 2 từ khoá khác nhau, so sánh kết quả.']],
  ['5', 'C', 'Thao tác với tệp và thư mục', 'Tạo, đổi tên, sao chép, xoá tệp và thư mục.', ['Tạo cây thư mục “Học tập/Toán, Tiếng Việt, Tin học” và lưu một tệp vào đúng thư mục.']],
  ['6', 'D', 'Sử dụng phần mềm khi được phép', 'Tôn trọng bản quyền phần mềm, không dùng phần mềm lậu.', ['Nêu một ví dụ về sử dụng phần mềm không có bản quyền và tác hại của nó.']],
  ['7', 'E', 'Tạo bài trình chiếu', 'Tạo bài trình chiếu có nhiều trang, chèn hình ảnh.', ['Tạo bài trình chiếu 3 trang về một chủ đề em yêu thích.']],
  ['8', 'E', 'Định dạng, tạo hiệu ứng cho trang chiếu', 'Định dạng chữ, thêm hiệu ứng chuyển trang.', ['Thêm hiệu ứng chuyển trang phù hợp cho bài trình chiếu đã làm.']],
  ['9', 'E', 'Thực hành tìm kiếm thông tin và trình chiếu', 'Kết hợp tìm kiếm thông tin và trình bày bằng trang chiếu.', ['Tìm thông tin và làm bài trình chiếu giới thiệu một danh lam thắng cảnh.']],
  ['10', 'E', 'Phần mềm soạn thảo văn bản', 'Gõ văn bản tiếng Việt, chỉnh sửa, lưu văn bản.', ['Gõ một đoạn thơ 4 dòng có dấu tiếng Việt và lưu với tên của em.']],
  ['11', 'E', 'Chỉnh sửa văn bản', 'Chọn, sao chép, di chuyển, xoá đoạn văn bản.', ['Sắp xếp lại các câu bị xáo trộn thành đoạn văn đúng.']],
  ['12', 'E', 'Phần mềm luyện tập kĩ năng', 'Sử dụng phần mềm học tập để luyện kĩ năng.', ['Luyện tập với phần mềm học tập ít nhất 15 phút và ghi lại kết quả.']],
  ['13', 'F', 'Chơi cùng máy tính', 'Làm quen với Scratch qua các dự án có sẵn.', ['Mở một dự án Scratch mẫu, chạy thử và kể lại nhân vật làm gì.']],
  ['14', 'F', 'Khám phá môi trường lập trình trực quan', 'Sân khấu, nhân vật, nhóm lệnh và vùng lập trình trong Scratch.', ['Chỉ ra các vùng chính của Scratch; kéo thả lệnh cho nhân vật di chuyển.']],
  ['15', 'F', 'Bắt đầu tạo chương trình', 'Ghép các khối lệnh thành chương trình đơn giản (tuần tự).', ['Tạo chương trình cho mèo đi 10 bước rồi nói “Xin chào!”.']],
  ['16', 'F', 'Tạo chương trình máy tính để diễn tả ý tưởng', 'Từ ý tưởng đến chương trình: kịch bản → khối lệnh.', ['Viết kịch bản và tạo chương trình kể một câu chuyện ngắn có 2 nhân vật.']],
]);

grade(5, 9, [
  ['1', 'A', 'Em có thể làm gì với máy tính', 'Máy tính hỗ trợ học tập, giải trí, giao tiếp.', ['Liệt kê 5 việc em có thể làm với máy tính và lợi ích của từng việc.']],
  ['2', 'B', 'Tìm kiếm thông tin trên website', 'Tìm thông tin trong một website cụ thể.', ['Tìm trên website của một tờ báo thiếu nhi một bài viết về khoa học.']],
  ['3', 'C', 'Thông tin trong giải quyết vấn đề', 'Thu thập, sắp xếp thông tin để giải quyết vấn đề.', ['Lập bảng thông tin để chọn địa điểm tham quan cho lớp.']],
  ['4', 'C', 'Tổ chức cây thư mục để lưu và tìm tệp', 'Cây thư mục giúp tìm tệp nhanh.', ['Vẽ cây thư mục lưu bài học các môn và tạo trên máy tính.']],
  ['5', 'D', 'Bản quyền nội dung thông tin', 'Tôn trọng bản quyền khi dùng hình ảnh, bài viết trên mạng.', ['Ghi nguồn cho một hình ảnh lấy từ Internet trong bài làm của em.']],
  ['6', 'E', 'Định dạng kí tự và bố trí hình ảnh trong văn bản', 'Định dạng chữ, chèn và căn chỉnh hình ảnh.', ['Soạn thiệp chúc mừng có định dạng chữ và một hình ảnh.']],
  ['7', 'E', 'Thực hành soạn thảo văn bản', 'Soạn văn bản hoàn chỉnh, trình bày đẹp.', ['Soạn bài giới thiệu về trường em (khoảng 1 trang).']],
  ['8', 'E', 'Phần mềm học tập', 'Sử dụng phần mềm học tập phù hợp.', ['Dùng phần mềm học tập và chia sẻ với bạn một mẹo hay.']],
  ['9', 'F', 'Cấu trúc tuần tự', 'Các lệnh thực hiện lần lượt từ trên xuống dưới.', ['Tạo chương trình Scratch vẽ hình vuông bằng các lệnh tuần tự.']],
  ['10', 'F', 'Cấu trúc lặp', 'Lặp lại một nhóm lệnh nhiều lần (lặp với số lần biết trước, lặp mãi mãi).', ['Sửa chương trình vẽ hình vuông dùng khối “lặp lại 4”.', 'Xem mô phỏng vòng lặp tính tổng.'], ['sum-for']],
  ['11', 'F', 'Cấu trúc rẽ nhánh', 'Chọn việc cần làm theo điều kiện: “nếu … thì … nếu không thì …”.', ['Tạo chương trình: nếu chạm màu đỏ thì mèo nói “Ối!”.', 'Xem mô phỏng rẽ nhánh chẵn/lẻ.'], ['if-even-odd']],
  ['12', 'F', 'Sử dụng biến trong chương trình', 'Biến dùng để lưu dữ liệu thay đổi, ví dụ điểm số.', ['Tạo biến “điểm”, tăng 1 mỗi khi bắt được quả táo.'], ['sum-for']],
  ['13', 'F', 'Sử dụng biểu thức trong chương trình', 'Biểu thức số học và so sánh trong Scratch.', ['Tạo chương trình hỏi hai số và nói ra tổng của chúng.']],
  ['14', 'F', 'Từ kịch bản đến chương trình', 'Xây dựng dự án hoàn chỉnh từ kịch bản.', ['Làm trò chơi “Hứng táo” có tính điểm.']],
]);

// ─────────────────────────────── THCS ───────────────────────────────
grade(6, 9, [
  ['1', 'A', 'Thông tin và dữ liệu', 'Phân biệt thông tin và dữ liệu; vai trò của thông tin.', ['Nêu 3 ví dụ: dữ liệu nào → mang thông tin gì → giúp em quyết định điều gì.']],
  ['2', 'A', 'Xử lí thông tin', 'Các bước xử lí thông tin: thu nhận, lưu trữ, xử lí, truyền.', ['Mô tả 4 bước xử lí thông tin khi em đi qua ngã tư có đèn giao thông.']],
  ['3', 'A', 'Thông tin trong máy tính', 'Bit, byte và các đơn vị đo dung lượng.', ['Đổi đơn vị: 2 GB bằng bao nhiêu MB? Một USB 16 GB chứa được khoảng bao nhiêu ảnh 4 MB?'], ['decimal-to-binary']],
  ['4', 'B', 'Mạng máy tính', 'Thành phần của mạng: thiết bị đầu cuối, thiết bị kết nối, phần mềm mạng.', ['Vẽ sơ đồ mạng của phòng máy trường em.']],
  ['5', 'B', 'Internet', 'Đặc điểm và lợi ích của Internet.', ['Liệt kê 3 lợi ích và 2 tác hại khi sử dụng Internet.']],
  ['6', 'C', 'Mạng thông tin toàn cầu', 'Trang web, website, địa chỉ web, trình duyệt.', ['Truy cập một website học tập, chỉ ra địa chỉ trang và các siêu liên kết.']],
  ['7', 'C', 'Tìm kiếm thông tin trên Internet', 'Máy tìm kiếm và cách chọn từ khoá.', ['Tìm thông tin “Vịnh Hạ Long” với từ khoá có và không có dấu ngoặc kép, so sánh.']],
  ['8', 'C', 'Thư điện tử', 'Tài khoản thư, gửi/nhận thư, an toàn khi dùng thư.', ['Soạn một thư điện tử gửi thầy cô (có tiêu đề, lời chào, nội dung, lời kết).']],
  ['9', 'D', 'An toàn thông tin trên Internet', 'Bảo vệ thông tin cá nhân, mật khẩu mạnh, phòng tránh lừa đảo.', ['Đặt một mật khẩu mạnh theo quy tắc và giải thích vì sao nó mạnh.']],
  ['10', 'E', 'Sơ đồ tư duy', 'Tạo sơ đồ tư duy bằng tay và bằng phần mềm.', ['Vẽ sơ đồ tư duy tóm tắt chủ đề “Mạng máy tính”.']],
  ['11', 'E', 'Định dạng văn bản', 'Định dạng kí tự, đoạn văn, trang.', ['Định dạng bài thơ theo mẫu: tiêu đề in đậm, căn giữa, giãn dòng 1.5.']],
  ['12', 'E', 'Trình bày thông tin ở dạng bảng', 'Tạo và chỉnh sửa bảng trong văn bản.', ['Tạo bảng thời khoá biểu của lớp em.']],
  ['13', 'E', 'Thực hành: Tìm kiếm và thay thế', 'Tìm kiếm, thay thế từ trong văn bản.', ['Dùng “Thay thế” sửa tất cả lỗi chính tả “ko” → “không” trong văn bản mẫu.']],
  ['14', 'E', 'Thực hành tổng hợp: Hoàn thiện sổ lưu niệm', 'Vận dụng tổng hợp kĩ năng soạn thảo.', ['Hoàn thiện sổ lưu niệm của lớp (có bảng, hình ảnh, định dạng).']],
  ['15', 'F', 'Thuật toán', 'Thuật toán là dãy hữu hạn các bước để giải bài toán; mô tả bằng ngôn ngữ tự nhiên hoặc sơ đồ khối.', ['Mô tả thuật toán tìm số lớn nhất trong dãy số bằng các bước và bằng sơ đồ khối.', 'Chạy mô phỏng từng bước và đối chiếu với thuật toán của em.'], ['find-max']],
  ['16', 'F', 'Các cấu trúc điều khiển', 'Cấu trúc tuần tự, rẽ nhánh và lặp.', ['Vẽ sơ đồ khối cho bài toán: kiểm tra một số chẵn hay lẻ.', 'Chạy mô phỏng rẽ nhánh và vòng lặp, ghi lại các bước.'], ['if-even-odd', 'sum-for']],
  ['17', 'F', 'Chương trình máy tính', 'Chương trình là thuật toán được viết bằng ngôn ngữ lập trình (Scratch).', ['Viết chương trình Scratch tính tổng 1 + 2 + … + n.'], ['sum-for']],
]);

grade(7, 9, [
  ['1', 'A', 'Thiết bị vào – ra', 'Các thiết bị vào, ra và thiết bị lưu trữ.', ['Phân loại 10 thiết bị thành thiết bị vào / ra / vừa vào vừa ra.']],
  ['2', 'A', 'Phần mềm máy tính', 'Hệ điều hành và phần mềm ứng dụng.', ['Kể tên hệ điều hành và 3 phần mềm ứng dụng trên máy tính / điện thoại của gia đình em.']],
  ['3', 'A', 'Quản lí dữ liệu trong máy tính', 'Tệp, thư mục, phần mở rộng; sao lưu dữ liệu.', ['Sắp xếp các tệp bài học vào cây thư mục hợp lí; sao lưu sang USB/đám mây.']],
  ['4', 'B', 'Mạng xã hội và một số kênh trao đổi thông tin trên Internet', 'Lợi ích và rủi ro của mạng xã hội.', ['Liệt kê quy tắc an toàn khi dùng mạng xã hội.']],
  ['5', 'D', 'Ứng xử trên mạng', 'Văn hoá giao tiếp, phòng tránh bắt nạt trên mạng.', ['Xử lí tình huống: bạn em bị trêu chọc trong nhóm chat của lớp.']],
  ['6', 'E', 'Làm quen với phần mềm bảng tính', 'Giao diện, ô, hàng, cột, nhập dữ liệu.', ['Nhập bảng điểm 5 bạn trong tổ vào bảng tính.']],
  ['7', 'E', 'Tính toán tự động trên bảng tính', 'Công thức, địa chỉ ô.', ['Tính điểm trung bình bằng công thức dùng địa chỉ ô.']],
  ['8', 'E', 'Công cụ hỗ trợ tính toán', 'Hàm SUM, AVERAGE, MAX, MIN, COUNT.', ['Dùng hàm tìm điểm cao nhất, thấp nhất của tổ.'], ['find-max', 'list-average']],
  ['9', 'E', 'Trình bày bảng tính', 'Định dạng dữ liệu, kẻ khung, căn lề.', ['Trình bày bảng điểm đẹp, dễ đọc.']],
  ['10', 'E', 'Hoàn thiện bảng tính', 'In bảng tính, thêm/xoá hàng cột, sao chép dữ liệu.', ['Hoàn thiện và in bảng theo dõi chi tiêu của em trong 1 tuần.']],
  ['11', 'E', 'Tạo bài trình chiếu', 'Cấu trúc bài trình chiếu, trang tiêu đề, bố cục.', ['Tạo bài trình chiếu giới thiệu một nhà khoa học (5 trang).']],
  ['12', 'E', 'Định dạng đối tượng trên trang chiếu', 'Chèn, định dạng hình ảnh, hiệu ứng.', ['Thêm hình ảnh và hiệu ứng phù hợp cho bài trình chiếu.']],
  ['13', 'E', 'Thực hành tổng hợp: Hoàn thiện bài trình chiếu', 'Hoàn thiện và thuyết trình.', ['Thuyết trình bài của nhóm trong 3 phút.']],
  ['14', 'F', 'Thuật toán tìm kiếm tuần tự', 'Lần lượt so sánh từng phần tử với giá trị cần tìm cho đến khi thấy hoặc hết dãy.', ['Mô tả các bước tìm số 7 trong dãy 4, 9, 2, 7, 5, 1 bằng tìm kiếm tuần tự.', 'Chạy mô phỏng, đếm số lần so sánh; thử với số không có trong dãy.', 'Trả lời: trường hợp nào phải so sánh nhiều lần nhất?'], ['linear-search']],
  ['15', 'F', 'Thuật toán tìm kiếm nhị phân', 'Trên dãy đã sắp xếp, so sánh với phần tử giữa rồi loại bỏ một nửa dãy sau mỗi lần so sánh.', ['Thực hiện tìm số 23 trong dãy đã sắp xếp bằng tìm kiếm nhị phân (ghi vùng tìm kiếm sau mỗi bước).', 'So sánh số lần so sánh giữa tìm kiếm tuần tự và nhị phân trên cùng một dãy.', 'Giải thích vì sao tìm kiếm nhị phân cần dãy đã sắp xếp.'], ['binary-search', 'linear-search']],
  ['16', 'F', 'Thuật toán sắp xếp', 'Sắp xếp nổi bọt (đổi chỗ cặp kề nhau sai thứ tự) và sắp xếp chọn (chọn phần tử nhỏ nhất đưa lên đầu).', ['Sắp xếp dãy 5, 3, 8, 1, 4 tăng dần bằng thuật toán nổi bọt, ghi dãy sau mỗi lượt.', 'Làm lại với thuật toán sắp xếp chọn; so sánh số lần đổi chỗ của hai cách.', 'Chạy mô phỏng để kiểm tra kết quả của em.'], ['bubble-sort', 'selection-sort']],
]);

grade(8, 7, [
  ['1', 'A', 'Lược sử công cụ tính toán', 'Từ bàn tính, máy tính cơ học đến máy tính điện tử các thế hệ.', ['Lập dòng thời gian các công cụ tính toán tiêu biểu.']],
  ['2', 'C', 'Thông tin trong môi trường số', 'Đặc điểm thông tin số, độ tin cậy của thông tin.', ['Đánh giá độ tin cậy của 2 nguồn tin về cùng một sự kiện.']],
  ['3', 'C', 'Thực hành: Khai thác thông tin số', 'Tìm kiếm, đánh giá và sử dụng thông tin số.', ['Tìm và tổng hợp thông tin về một nghề em quan tâm, ghi rõ nguồn.']],
  ['4', 'D', 'Đạo đức và văn hoá trong sử dụng công nghệ kĩ thuật số', 'Vi phạm bản quyền, tin giả, hành vi thiếu văn hoá trên mạng.', ['Nêu 3 hành vi vi phạm đạo đức khi dùng công nghệ số và cách phòng tránh.']],
  ['5', 'E', 'Sử dụng bảng tính giải quyết bài toán thực tế', 'Địa chỉ tương đối, tuyệt đối; sao chép công thức.', ['Lập bảng tính tiền điện của gia đình theo bậc thang.']],
  ['6', 'E', 'Sắp xếp và lọc dữ liệu', 'Sắp xếp, lọc dữ liệu trong bảng tính.', ['Sắp xếp bảng điểm theo điểm trung bình giảm dần; lọc các bạn đạt từ 8 trở lên.', 'Xem mô phỏng: máy tính sắp xếp dữ liệu như thế nào.'], ['bubble-sort']],
  ['7', 'E', 'Trực quan hoá dữ liệu', 'Biểu đồ cột, đường, tròn.', ['Vẽ biểu đồ phù hợp thể hiện kết quả học tập của lớp.']],
  ['8a', 'E', 'Làm việc với danh sách dạng liệt kê và hình ảnh trong văn bản', 'Danh sách liệt kê, chèn và định dạng hình ảnh.', ['Soạn hướng dẫn nấu một món ăn có danh sách các bước và hình minh hoạ.']],
  ['9a', 'E', 'Tạo đầu trang, chân trang cho văn bản', 'Header, footer, đánh số trang.', ['Thêm đầu trang tên trường và số trang cho bài báo cáo.']],
  ['10a', 'E', 'Định dạng nâng cao cho trang chiếu', 'Màu nền, phông chữ, hiệu ứng nâng cao.', ['Định dạng lại bài trình chiếu theo một chủ đề màu thống nhất.']],
  ['11a', 'E', 'Sử dụng bản mẫu tạo bài trình chiếu', 'Dùng mẫu (template) để tạo bài trình chiếu nhanh.', ['Tạo bài trình chiếu từ bản mẫu giới thiệu câu lạc bộ của trường.']],
  ['12', 'F', 'Thuật toán, chương trình máy tính', 'Mô tả thuật toán và thể hiện bằng chương trình Scratch.', ['Viết thuật toán và chương trình tính tổng các số từ 1 đến n.'], ['sum-for']],
  ['13', 'F', 'Biểu diễn dữ liệu', 'Hằng, biến, kiểu dữ liệu, biểu thức.', ['Tạo chương trình hỏi chiều dài, chiều rộng và tính chu vi, diện tích hình chữ nhật.'], ['list-average']],
  ['14', 'F', 'Cấu trúc điều khiển', 'Tuần tự, rẽ nhánh (nếu … thì … nếu không thì …), lặp (lặp với số lần biết trước, lặp có điều kiện).', ['Viết chương trình kiểm tra một số là chẵn hay lẻ.', 'Viết chương trình kiểm tra số nguyên tố; chạy mô phỏng để theo dõi vòng lặp.'], ['if-even-odd', 'prime-check', 'sum-for']],
  ['15', 'F', 'Gỡ lỗi', 'Lỗi cú pháp, lỗi logic; cách tìm và sửa lỗi.', ['Tìm và sửa 3 lỗi trong chương trình mẫu thầy cô giao.']],
  ['16', 'G', 'Tin học và nghề nghiệp', 'Các nghề liên quan đến tin học.', ['Tìm hiểu và giới thiệu một nghề thuộc lĩnh vực tin học.']],
]);

grade(9, 8, [
  ['1', 'A', 'Thế giới kĩ thuật số', 'Thiết bị có gắn bộ xử lí, ảnh hưởng của công nghệ số.', ['Kể 5 thiết bị trong gia đình có bộ xử lí và chức năng của chúng.']],
  ['2', 'C', 'Thông tin trong giải quyết vấn đề', 'Vai trò, chất lượng của thông tin khi giải quyết vấn đề.', ['Thu thập thông tin để lựa chọn chiếc máy tính phù hợp cho học tập.']],
  ['3', 'C', 'Thực hành: Đánh giá chất lượng thông tin', 'Tính mới, chính xác, đầy đủ, sử dụng được.', ['Đánh giá chất lượng 3 nguồn thông tin theo tiêu chí đã học.']],
  ['4', 'D', 'Một số vấn đề pháp lí về sử dụng dịch vụ Internet', 'Luật An ninh mạng, quyền và nghĩa vụ khi dùng Internet.', ['Phân tích một tình huống vi phạm pháp luật trên mạng.']],
  ['5', 'E', 'Tìm hiểu phần mềm mô phỏng', 'Phần mềm mô phỏng hiện tượng tự nhiên, thí nghiệm.', ['Dùng một phần mềm mô phỏng (PhET…) và mô tả hiện tượng quan sát được.']],
  ['6', 'E', 'Thực hành: Khai thác phần mềm mô phỏng', 'Khai thác phần mềm mô phỏng phục vụ học tập.', ['Báo cáo kết quả thí nghiệm ảo bằng bảng số liệu.']],
  ['7', 'E', 'Trình bày thông tin trong trao đổi và hợp tác', 'Chọn cách trình bày thông tin phù hợp (bảng, biểu đồ, sơ đồ).', ['Trình bày kết quả khảo sát của nhóm bằng biểu đồ và sơ đồ.']],
  ['8', 'E', 'Thực hành: Sử dụng công cụ trực quan trình bày thông tin', 'Kết hợp công cụ trực quan khi trình bày.', ['Làm bài trình chiếu có biểu đồ và sơ đồ để báo cáo dự án.']],
  ['9a', 'E', 'Sử dụng công cụ xác thực dữ liệu', 'Data Validation trong bảng tính.', ['Tạo bảng nhập điểm chỉ cho phép giá trị từ 0 đến 10.']],
  ['10a', 'E', 'Sử dụng hàm COUNTIF', 'Đếm theo điều kiện.', ['Đếm số bạn đạt điểm giỏi trong bảng điểm.'], ['string-count']],
  ['11a', 'E', 'Sử dụng hàm SUMIF', 'Tính tổng theo điều kiện.', ['Tính tổng chi tiêu theo từng loại khoản chi.']],
  ['12a', 'E', 'Sử dụng hàm IF', 'Hàm điều kiện IF trong bảng tính.', ['Xếp loại học sinh theo điểm trung bình bằng hàm IF lồng nhau.'], ['if-even-odd']],
  ['13a', 'E', 'Hoàn thiện bảng tính quản lí tài chính gia đình', 'Vận dụng tổng hợp hàm và định dạng.', ['Hoàn thiện bảng quản lí thu chi của gia đình trong 1 tháng.']],
  ['14', 'F', 'Giải quyết vấn đề', 'Quy trình giải quyết vấn đề: xác định, tìm giải pháp, thực hiện, đánh giá.', ['Áp dụng quy trình giải quyết vấn đề cho một vấn đề của lớp em.']],
  ['15', 'F', 'Bài toán tin học', 'Xác định đầu vào, đầu ra; chia bài toán thành bài toán nhỏ; thuật toán.', ['Xác định input/output và viết thuật toán tìm ƯCLN của hai số.', 'Chạy mô phỏng thuật toán Euclid và ghi lại giá trị a, b sau mỗi vòng lặp.'], ['gcd-while', 'prime-check']],
  ['16', 'F', 'Thực hành: Lập chương trình máy tính', 'Lập trình giải bài toán (Scratch hoặc ngôn ngữ trực quan).', ['Viết chương trình tìm số lớn nhất trong danh sách điểm.'], ['find-max', 'list-average']],
  ['17', 'G', 'Tin học và thế giới nghề nghiệp', 'Nghề nghiệp trong lĩnh vực tin học, kĩ năng cần có.', ['Tìm hiểu yêu cầu của một nghề tin học và tự đánh giá mức độ phù hợp của bản thân.']],
]);

// ─────────────────────────────── THPT ───────────────────────────────
const PY = (code: string): LibSample => ({ lang: 'python', code });

grade(10, 17, [
  ['1', 'A', 'Thông tin và xử lí thông tin', 'Thông tin, dữ liệu, xử lí thông tin trong máy tính; đơn vị đo.', ['Phân biệt thông tin và dữ liệu qua 3 ví dụ.']],
  ['2', 'A', 'Vai trò của thiết bị thông minh và tin học đối với xã hội', 'Thiết bị thông minh, cách mạng công nghiệp 4.0.', ['Giới thiệu một thiết bị thông minh và tác động của nó tới đời sống.']],
  ['3', 'A', 'Một số kiểu dữ liệu và dữ liệu văn bản', 'Bảng mã ASCII, Unicode.', ['Tra mã ASCII của các chữ cái trong tên em.']],
  ['4', 'A', 'Hệ nhị phân và dữ liệu số nguyên', 'Biểu diễn số nguyên ở hệ nhị phân; đổi cơ số; phép tính nhị phân.', ['Đổi các số 13, 25, 100 sang hệ nhị phân (ghi rõ các bước chia).', 'Chạy mô phỏng chương trình Python đổi cơ số, đối chiếu kết quả.'], ['decimal-to-binary']],
  ['5', 'A', 'Dữ liệu lôgic', 'Giá trị True/False, các phép toán AND, OR, NOT.', ['Lập bảng chân trị cho biểu thức (A AND B) OR (NOT A).']],
  ['6', 'A', 'Dữ liệu âm thanh và hình ảnh', 'Số hoá âm thanh, ảnh bitmap, độ phân giải.', ['Tính dung lượng của một ảnh 1920×1080 pixel, 24 bit màu.']],
  ['7', 'A', 'Thực hành sử dụng thiết bị số thông dụng', 'Sử dụng điện thoại thông minh, máy tính bảng hiệu quả.', ['Thực hiện cài đặt bảo mật cơ bản trên điện thoại.']],
  ['8', 'B', 'Mạng máy tính trong cuộc sống hiện đại', 'Mạng LAN, Internet, IoT, điện toán đám mây.', ['Kể 3 ứng dụng IoT và điện toán đám mây trong đời sống.']],
  ['9', 'D', 'An toàn trên không gian mạng', 'Phần mềm độc hại, lừa đảo trực tuyến, cách phòng chống.', ['Nhận diện dấu hiệu của một thư lừa đảo (phishing) mẫu.']],
  ['10', 'C', 'Thực hành khai thác tài nguyên trên Internet', 'Tìm kiếm nâng cao, khai thác dịch vụ trực tuyến.', ['Dùng toán tử tìm kiếm nâng cao (site:, filetype:) tìm tài liệu học tập.']],
  ['11', 'D', 'Ứng xử trên môi trường số. Nghĩa vụ tôn trọng bản quyền', 'Luật Sở hữu trí tuệ, giấy phép Creative Commons.', ['Tìm một hình ảnh có giấy phép CC và ghi nguồn đúng cách.']],
  ['12', 'E', 'Phần mềm thiết kế đồ hoạ', 'Đồ hoạ vector với Inkscape.', ['Vẽ logo đơn giản cho lớp bằng các hình cơ bản.']],
  ['13', 'E', 'Bổ sung các đối tượng đồ hoạ', 'Thêm, nhóm, căn chỉnh đối tượng.', ['Thiết kế thiệp mời có nhiều đối tượng được căn chỉnh.']],
  ['14', 'E', 'Làm việc với đối tượng đường và văn bản', 'Công cụ Bezier, văn bản theo đường.', ['Vẽ hình bằng đường cong Bezier và đặt chữ theo đường.']],
  ['15', 'E', 'Hoàn thiện hình ảnh đồ hoạ', 'Màu tô, nét, xuất ảnh.', ['Hoàn thiện và xuất poster cho sự kiện của trường.']],
  ['16', 'F', 'Ngôn ngữ lập trình bậc cao và Python', 'Làm quen Python, chế độ gõ lệnh trực tiếp và soạn chương trình.', ['Cài đặt/mở Python, chạy lệnh print("Xin chào") và một số phép tính.'], [], PY('print("Xin chào, Python!")\nprint(2 + 3 * 4)\nprint(17 // 5, 17 % 5)')],
  ['17', 'F', 'Biến và lệnh gán', 'Biến, quy tắc đặt tên, lệnh gán, biểu thức số học.', ['Viết chương trình hoán đổi giá trị hai biến a, b.'], ['sum-for'], PY('a = 5\nb = 9\na, b = b, a\nprint(a, b)')],
  ['18', 'F', 'Các lệnh vào ra đơn giản', 'Lệnh input(), print(), chuyển kiểu int(), float().', ['Viết chương trình nhập bán kính, in chu vi và diện tích hình tròn.'], ['sum-for'], PY('r = float(input("Bán kính: "))\nprint("Chu vi:", 2 * 3.14 * r)\nprint("Diện tích:", 3.14 * r * r)')],
  ['19', 'F', 'Câu lệnh rẽ nhánh if', 'Biểu thức lôgic, if, if…else, if…elif…else.', ['Viết chương trình kiểm tra số chẵn/lẻ; chạy mô phỏng để thấy nhánh nào được chạy.', 'Viết chương trình xếp loại học lực theo điểm trung bình.'], ['if-even-odd']],
  ['20', 'F', 'Câu lệnh lặp for', 'Lệnh range(), vòng lặp for với số lần biết trước.', ['Viết chương trình tính tổng 1 + 2 + … + n; theo dõi giá trị i và tong qua từng vòng lặp bằng mô phỏng.', 'Viết chương trình in bảng cửu chương của số n.'], ['sum-for']],
  ['21', 'F', 'Câu lệnh lặp while', 'Vòng lặp với số lần không biết trước.', ['Viết chương trình tìm ƯCLN theo thuật toán Euclid; ghi giá trị a, b, r sau mỗi vòng lặp.', 'Viết chương trình kiểm tra số nguyên tố dùng while.'], ['gcd-while', 'prime-check']],
  ['22', 'F', 'Kiểu dữ liệu danh sách', 'Tạo danh sách (list), truy cập phần tử theo chỉ số, duyệt danh sách.', ['Nhập danh sách điểm, tính tổng và điểm trung bình.'], ['list-average']],
  ['23', 'F', 'Một số lệnh làm việc với dữ liệu danh sách', 'append, insert, remove, len, toán tử in.', ['Viết chương trình tìm điểm cao nhất trong danh sách mà không dùng hàm max().'], ['find-max', 'linear-search']],
  ['24', 'F', 'Xâu kí tự', 'Xâu, chỉ số, độ dài, duyệt xâu.', ['Đếm số lần xuất hiện của một kí tự trong xâu.'], ['string-count']],
  ['25', 'F', 'Một số lệnh làm việc với xâu kí tự', 'find, split, join, upper, lower, cắt xâu.', ['Chuẩn hoá họ tên: bỏ khoảng trắng thừa, viết hoa chữ cái đầu mỗi từ.'], ['string-count'], PY('ten = "  nguyen   van   an "\nten = " ".join(ten.split())\nprint(ten.title())')],
  ['26', 'F', 'Hàm trong Python', 'Hàm có sẵn và hàm tự định nghĩa (def, return).', ['Viết hàm giai_thua(n) và gọi hàm với n = 5; theo dõi lời gọi hàm bằng mô phỏng.'], ['function-factorial']],
  ['27', 'F', 'Tham số của hàm', 'Tham số, đối số, giá trị trả về.', ['Viết hàm ucln(a, b) và dùng nó để rút gọn phân số.'], ['function-factorial', 'gcd-while']],
  ['28', 'F', 'Phạm vi của biến', 'Biến cục bộ, biến toàn cục.', ['Dự đoán kết quả chương trình mẫu có biến cục bộ/toàn cục rồi chạy kiểm tra.'], [], PY('x = 10\ndef f():\n    x = 5\n    print("Trong hàm:", x)\nf()\nprint("Ngoài hàm:", x)')],
  ['29', 'F', 'Nhận biết lỗi chương trình', 'Lỗi cú pháp, lỗi ngoại lệ (runtime), lỗi lôgic.', ['Phân loại lỗi trong 5 đoạn chương trình mẫu.']],
  ['30', 'F', 'Kiểm thử và gỡ lỗi chương trình', 'Bộ test, in giá trị trung gian, chạy từng bước.', ['Thiết kế bộ test cho chương trình kiểm tra số nguyên tố (gồm trường hợp biên 0, 1, 2).'], ['prime-check']],
  ['31', 'F', 'Thực hành viết chương trình đơn giản', 'Vận dụng tổng hợp các lệnh đã học.', ['Viết chương trình nhập n số, in số lớn nhất, nhỏ nhất và trung bình.'], ['find-max', 'list-average']],
  ['32', 'F', 'Ôn tập lập trình Python', 'Hệ thống kiến thức lập trình cơ bản.', ['Làm bộ bài tập ôn tập do thầy cô giao.']],
  ['33', 'G', 'Nghề thiết kế đồ hoạ máy tính', 'Công việc, yêu cầu của nghề thiết kế đồ hoạ.', ['Tìm hiểu và giới thiệu về nghề thiết kế đồ hoạ.']],
  ['34', 'G', 'Nghề phát triển phần mềm', 'Quy trình và các vị trí trong phát triển phần mềm.', ['Tìm hiểu một công ty phần mềm Việt Nam và các vị trí công việc.']],
]);

grade(11, 16, [
  ['1', 'A', 'Hệ điều hành', 'Chức năng, lịch sử phát triển của hệ điều hành.', ['So sánh Windows, Linux, Android theo 3 tiêu chí.']],
  ['2', 'A', 'Thực hành sử dụng hệ điều hành', 'Quản lí tệp, cài đặt, cấu hình cơ bản.', ['Thực hiện các thao tác quản lí tệp và tài khoản người dùng.']],
  ['3', 'A', 'Phần mềm nguồn mở và phần mềm chạy trên Internet', 'Giấy phép phần mềm, phần mềm nguồn mở.', ['Kể 3 phần mềm nguồn mở và phần mềm thương mại tương ứng.']],
  ['4', 'A', 'Bên trong máy tính', 'CPU, bộ nhớ, mạch lôgic.', ['Mô tả chức năng các thành phần trên bo mạch chủ.']],
  ['5', 'A', 'Kết nối máy tính với các thiết bị số', 'Cổng kết nối, thiết bị ngoại vi.', ['Kết nối máy tính với máy chiếu/máy in và mô tả các bước.']],
  ['6', 'C', 'Lưu trữ và chia sẻ tệp tin trên Internet', 'Lưu trữ đám mây, phân quyền chia sẻ.', ['Chia sẻ thư mục bài tập nhóm trên dịch vụ đám mây với quyền phù hợp.']],
  ['7', 'C', 'Thực hành tìm kiếm thông tin trên Internet', 'Tìm kiếm nâng cao, đánh giá nguồn.', ['Tìm 3 nguồn học thuật về một chủ đề và đánh giá độ tin cậy.']],
  ['8', 'C', 'Thực hành nâng cao sử dụng thư điện tử và mạng xã hội', 'Quản lí thư, bộ lọc, quyền riêng tư.', ['Tạo bộ lọc thư và thiết lập quyền riêng tư cho tài khoản mạng xã hội.']],
  ['9', 'D', 'Giao tiếp an toàn trên Internet', 'Lừa đảo, bắt nạt mạng, bảo vệ dữ liệu cá nhân.', ['Xây dựng bộ quy tắc giao tiếp an toàn cho lớp.']],
  ['10', 'E', 'Lưu trữ dữ liệu và khai thác thông tin phục vụ quản lí', 'Nhu cầu lưu trữ, khai thác dữ liệu.', ['Phân tích bài toán quản lí thư viện trường: cần lưu dữ liệu gì?']],
  ['11', 'E', 'Cơ sở dữ liệu', 'Khái niệm CSDL, tính nhất quán, toàn vẹn.', ['Nêu ví dụ về dữ liệu dư thừa, không nhất quán và cách khắc phục.']],
  ['12', 'E', 'Hệ quản trị cơ sở dữ liệu và hệ cơ sở dữ liệu', 'Chức năng của hệ QTCSDL.', ['Kể tên 3 hệ quản trị CSDL phổ biến.']],
  ['13', 'E', 'Cơ sở dữ liệu quan hệ', 'Bảng, bản ghi, trường, khoá chính, khoá ngoài.', ['Thiết kế bảng HocSinh và Lop với khoá chính, khoá ngoài.']],
  ['14', 'E', 'SQL – Ngôn ngữ truy vấn có cấu trúc', 'CREATE, INSERT, SELECT, WHERE, ORDER BY.', ['Viết câu lệnh SQL lấy danh sách học sinh lớp 11A1 sắp xếp theo tên.'], [], { lang: 'sql', code: "SELECT ho_ten, diem_tb\nFROM hoc_sinh\nWHERE lop = '11A1'\nORDER BY diem_tb DESC;" }],
  ['15', 'E', 'Bảo mật và an toàn hệ cơ sở dữ liệu', 'Phân quyền, sao lưu, mã hoá.', ['Đề xuất phương án phân quyền cho CSDL điểm của trường.']],
  ['17', 'F', 'Dữ liệu mảng một chiều và hai chiều', 'Mảng (list) một chiều, hai chiều trong Python.', ['Nhập điểm nhiều môn của một lớp vào mảng hai chiều; tính trung bình từng bạn.'], ['list-average', 'find-max'], undefined, 'Định hướng Khoa học máy tính'],
  ['18', 'F', 'Thực hành dữ liệu mảng một chiều và hai chiều', 'Duyệt mảng, xử lí dữ liệu bảng.', ['Tìm học sinh có điểm trung bình cao nhất lớp.'], ['find-max'], undefined, 'Định hướng Khoa học máy tính'],
  ['19', 'F', 'Bài toán tìm kiếm', 'Tìm kiếm tuần tự và tìm kiếm nhị phân; cài đặt bằng Python.', ['Cài đặt hàm tim_tuan_tu và tim_nhi_phan; chạy mô phỏng để so sánh số lần so sánh.', 'Với n = 1000, ước lượng số lần so sánh tối đa của mỗi thuật toán.'], ['linear-search', 'binary-search'], undefined, 'Định hướng Khoa học máy tính'],
  ['20', 'F', 'Thực hành bài toán tìm kiếm', 'Vận dụng tìm kiếm vào bài toán thực tế.', ['Tìm học sinh theo số báo danh trong danh sách đã sắp xếp bằng tìm kiếm nhị phân.'], ['binary-search'], undefined, 'Định hướng Khoa học máy tính'],
  ['21', 'F', 'Các thuật toán sắp xếp đơn giản', 'Sắp xếp chèn, sắp xếp chọn, sắp xếp nổi bọt; cài đặt bằng Python.', ['Cài đặt 3 thuật toán sắp xếp; chạy mô phỏng từng bước với cùng một dãy và ghi số phép so sánh / đổi chỗ.', 'Giải thích vì sao sắp xếp chèn nhanh với dãy gần như đã sắp xếp.'], ['insertion-sort', 'selection-sort', 'bubble-sort'], undefined, 'Định hướng Khoa học máy tính'],
  ['22', 'F', 'Thực hành bài toán sắp xếp', 'Cải tiến thuật toán sắp xếp, sắp xếp theo khoá.', ['Cải tiến sắp xếp nổi bọt: dừng sớm khi một lượt không có lần đổi chỗ nào.', 'Sắp xếp danh sách học sinh theo điểm giảm dần.'], ['bubble-sort', 'insertion-sort'], undefined, 'Định hướng Khoa học máy tính'],
  ['23', 'F', 'Kiểm thử và đánh giá chương trình', 'Kiểm thử, tính đúng đắn và hiệu quả của chương trình.', ['Thiết kế bộ test cho hàm sắp xếp (dãy rỗng, 1 phần tử, đã sắp, ngược thứ tự, có phần tử trùng).'], ['bubble-sort'], undefined, 'Định hướng Khoa học máy tính'],
  ['24', 'F', 'Đánh giá độ phức tạp thời gian thuật toán', 'Kí hiệu O lớn: O(1), O(log n), O(n), O(n²).', ['Đếm số phép so sánh của tìm kiếm tuần tự, nhị phân và sắp xếp nổi bọt với n = 5, 10 (dùng mô phỏng) rồi nhận xét.'], ['linear-search', 'binary-search', 'bubble-sort'], undefined, 'Định hướng Khoa học máy tính'],
  ['25', 'F', 'Thực hành xác định độ phức tạp thời gian thuật toán', 'Đo thời gian chạy thực tế bằng Python.', ['Dùng module time đo thời gian sắp xếp danh sách 1000, 2000, 4000 phần tử.'], ['selection-sort'], PY('import time, random\nfor n in [1000, 2000, 4000]:\n    a = [random.randint(1, 10**6) for _ in range(n)]\n    t = time.time()\n    a.sort()\n    print(n, round(time.time() - t, 5), "giây")'), 'Định hướng Khoa học máy tính'],
  ['26', 'F', 'Phương pháp làm mịn dần trong thiết kế chương trình', 'Chia bài toán lớn thành các bước nhỏ dần.', ['Thiết kế chương trình quản lí điểm theo phương pháp làm mịn dần.'], [], undefined, 'Định hướng Khoa học máy tính'],
  ['27', 'F', 'Thực hành thiết kế chương trình theo phương pháp làm mịn dần', 'Vận dụng làm mịn dần.', ['Hoàn thiện chương trình đã thiết kế ở bài trước.'], [], undefined, 'Định hướng Khoa học máy tính'],
  ['28', 'F', 'Thiết kế chương trình theo mô đun', 'Chia chương trình thành các hàm/mô đun.', ['Tách chương trình quản lí điểm thành các hàm nhập, xử lí, xuất.'], ['function-factorial'], undefined, 'Định hướng Khoa học máy tính'],
  ['29', 'F', 'Thực hành thiết kế chương trình theo mô đun', 'Vận dụng thiết kế mô đun.', ['Xây dựng chương trình nhiều hàm và kiểm thử từng hàm.'], [], undefined, 'Định hướng Khoa học máy tính'],
  ['30', 'F', 'Thiết lập thư viện cho chương trình', 'Tạo và sử dụng module riêng trong Python.', ['Tạo module thuattoan.py chứa các hàm sắp xếp, tìm kiếm và import để dùng.'], [], undefined, 'Định hướng Khoa học máy tính'],
  ['31', 'F', 'Thực hành thiết lập thư viện cho chương trình', 'Vận dụng thư viện tự tạo.', ['Dùng thư viện tự tạo để giải bài toán xếp hạng học sinh.'], [], undefined, 'Định hướng Khoa học máy tính'],
]);

const HTML = (code: string): LibSample => ({ lang: 'html', code });
grade(12, 12, [
  ['1', 'A', 'Làm quen với Trí tuệ nhân tạo', 'Khái niệm AI, AI hẹp và AI tổng quát.', ['Kể 3 ứng dụng AI em đã dùng và AI giúp gì trong ứng dụng đó.']],
  ['2', 'A', 'Trí tuệ nhân tạo trong khoa học và đời sống', 'Ứng dụng, cảnh báo về AI.', ['Thảo luận: lợi ích và rủi ro khi học sinh dùng AI để làm bài tập.']],
  ['3', 'B', 'Một số thiết bị mạng thông dụng', 'Switch, router, access point, modem.', ['Vẽ sơ đồ mạng gia đình em và chỉ ra chức năng từng thiết bị.']],
  ['4', 'B', 'Giao thức mạng', 'Giao thức TCP/IP, địa chỉ IP.', ['Xem địa chỉ IP của máy tính bằng lệnh ipconfig và giải thích.']],
  ['5', 'B', 'Thực hành chia sẻ tài nguyên trên mạng', 'Chia sẻ thư mục, máy in trong mạng LAN.', ['Chia sẻ một thư mục trong mạng phòng máy với quyền chỉ đọc.']],
  ['6', 'D', 'Giao tiếp và ứng xử trong không gian mạng', 'Văn hoá, pháp luật khi giao tiếp trên mạng.', ['Phân tích một tình huống ứng xử chưa đúng trên mạng và đề xuất cách xử lí.']],
  ['7', 'E', 'HTML và cấu trúc trang web', 'Thẻ HTML, cấu trúc html/head/body.', ['Tạo trang web giới thiệu bản thân có tiêu đề và đoạn văn.'], [], HTML('<!DOCTYPE html>\n<html>\n<head><title>Trang của em</title></head>\n<body>\n  <h1>Xin chào!</h1>\n  <p>Em là học sinh lớp 12.</p>\n</body>\n</html>')],
  ['8', 'E', 'Định dạng văn bản', 'Thẻ tiêu đề, đoạn, in đậm, in nghiêng.', ['Trình bày bài thơ bằng HTML có tiêu đề và định dạng chữ.'], [], HTML('<h2>Quê hương</h2>\n<p><b>Quê hương</b> là chùm khế ngọt<br>\nCho con trèo hái <i>mỗi ngày</i></p>')],
  ['9', 'E', 'Tạo danh sách, bảng', 'Thẻ ul, ol, li, table, tr, td.', ['Tạo bảng thời khoá biểu bằng HTML.'], [], HTML('<ol>\n  <li>Toán</li>\n  <li>Tin học</li>\n</ol>\n<table border="1">\n  <tr><th>Thứ</th><th>Môn</th></tr>\n  <tr><td>Hai</td><td>Tin học</td></tr>\n</table>')],
  ['10', 'E', 'Tạo liên kết', 'Thẻ a, liên kết trong trang và giữa các trang.', ['Tạo trang mục lục liên kết tới 3 trang con.'], [], HTML('<a href="#gioi-thieu">Đến phần giới thiệu</a>\n<h2 id="gioi-thieu">Giới thiệu</h2>\n<p>Nội dung…</p>')],
  ['11', 'E', 'Chèn tệp tin đa phương tiện và khung nội tuyến vào trang web', 'Thẻ img, audio, video, iframe.', ['Chèn hình ảnh và video giới thiệu trường vào trang web.']],
  ['12', 'E', 'Tạo biểu mẫu', 'Thẻ form, input, select, button.', ['Tạo biểu mẫu đăng kí câu lạc bộ.'], [], HTML('<form>\n  <label>Họ tên: <input type="text"></label><br>\n  <label>Lớp: <select><option>12A1</option><option>12A2</option></select></label><br>\n  <button type="button">Đăng kí</button>\n</form>')],
  ['13', 'E', 'Khái niệm, vai trò của CSS', 'CSS, cách nhúng CSS vào HTML, bộ chọn.', ['Thêm CSS đổi màu, phông chữ cho trang web đã làm.'], [], HTML('<style>\n  h1 { color: #2f74b5; font-family: Arial; }\n  p  { color: #444; }\n</style>\n<h1>Tiêu đề màu xanh</h1>\n<p>Đoạn văn màu xám.</p>')],
  ['14', 'E', 'Định dạng văn bản bằng CSS', 'Thuộc tính font, text-align, line-height.', ['Định dạng trang web theo mẫu thầy cô giao.']],
  ['15', 'E', 'Tạo màu cho chữ và nền', 'color, background, mã màu.', ['Thiết kế bảng màu thống nhất cho trang web của em.'], [], HTML('<div style="background:#fdf3d7;padding:12px">\n  <p style="color:#d2593b;font-weight:bold">Chữ cam trên nền vàng nhạt</p>\n</div>')],
  ['16', 'E', 'Định dạng khung', 'Mô hình hộp: margin, border, padding.', ['Tạo các thẻ “card” giới thiệu thành viên nhóm.'], [], HTML('<div style="border:2px solid #7552b3;padding:10px;margin:8px;border-radius:8px">\n  <b>Nguyễn An</b><br>Lớp 12A1\n</div>')],
  ['17', 'E', 'Các mức ưu tiên của bộ chọn', 'Độ ưu tiên của bộ chọn CSS.', ['Dự đoán màu chữ trong đoạn mã CSS có nhiều bộ chọn rồi kiểm tra.']],
  ['18', 'E', 'Thực hành tổng hợp thiết kế trang web', 'Thiết kế website nhiều trang.', ['Thiết kế website giới thiệu lớp em (ít nhất 3 trang, có liên kết, bảng, hình ảnh).']],
  ['19', 'G', 'Dịch vụ sửa chữa và bảo trì máy tính', 'Nghề sửa chữa, bảo trì máy tính.', ['Tìm hiểu công việc của kĩ thuật viên phần cứng.']],
  ['20', 'G', 'Nhóm nghề quản trị thuộc ngành công nghệ thông tin', 'Quản trị mạng, quản trị CSDL, quản trị hệ thống.', ['Giới thiệu một nghề quản trị trong ngành CNTT.']],
  ['', 'F', 'Học máy', 'Máy tính học từ dữ liệu: học có giám sát, không giám sát.', ['Nêu một bài toán thực tế có thể giải bằng học máy và dữ liệu cần có.'], [], undefined, 'Định hướng Khoa học máy tính'],
  ['', 'F', 'Khoa học dữ liệu', 'Thu thập, xử lí, phân tích, trực quan hoá dữ liệu.', ['Phân tích bảng điểm của lớp: tính trung bình, tìm điểm cao nhất, vẽ biểu đồ.'], ['list-average', 'find-max'], undefined, 'Định hướng Khoa học máy tính'],
  ['', 'F', 'Kĩ thuật mô phỏng', 'Dùng máy tính mô phỏng hiện tượng, quá trình thực tế.', ['Khai thác một phần mềm mô phỏng và rút ra nhận xét.'], [], undefined, 'Định hướng Khoa học máy tính'],
]);

export const LIB_LESSONS: readonly LibLesson[] = lessons;
export const getLibLesson = (slug: string) => LIB_LESSONS.find((l) => l.slug === slug);
export const LIB_GRADES = [3, 4, 5, 6, 7, 8, 9, 10, 11, 12];

/** Tài liệu giáo viên tải lên Kho học liệu */
export const LIB_FILE_EXTENSIONS = ['.pdf', '.doc', '.docx', '.ppt', '.pptx', '.xls', '.xlsx', '.png', '.jpg', '.jpeg', '.gif', '.webp', '.mp4', '.mp3', '.sb3', '.py', '.txt', '.zip'] as const;
export const LIB_MAX_FILE_MB = 50;

/** Bỏ dấu để tìm kiếm không phân biệt dấu */
export const foldVi = (s: string) => s.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/đ/g, 'd');
