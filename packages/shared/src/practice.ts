/**
 * Phòng thực hành (ưu tiên Scratch): bài theo bước + rubric chấm.
 * Học sinh làm trên Scratch rồi nộp link dự án đã chia sẻ và/hoặc file .sb3.
 */

export interface PracticeStep {
  title: string;
  instruction: string;
}

export interface RubricCriterion {
  criterion: string;
  points: number;
  description?: string;
}

export const PRACTICE_LEVELS = [1, 2, 3, 4, 5] as const;
export const PRACTICE_LEVEL_LABELS: Record<number, string> = {
  1: 'Làm quen',
  2: 'Cơ bản',
  3: 'Vận dụng',
  4: 'Nâng cao',
  5: 'Sáng tạo',
};

export const PRACTICE_PLATFORMS = ['Scratch', 'Python', 'Word', 'Excel', 'PowerPoint', 'Trình duyệt web', 'Sơ đồ tư duy', 'HTML/CSS', 'Phiếu học tập', 'Khác'] as const;

/** Dung lượng tối đa của file dự án nộp lên */
export const PRACTICE_MAX_FILE_MB = 20;
export const PRACTICE_FILE_EXTENSIONS = [
  '.sb3', '.sb2', '.py', '.png', '.jpg', '.jpeg', '.pdf', '.zip',
  '.docx', '.doc', '.xlsx', '.xls', '.pptx', '.ppt', '.odt', '.ods', '.odp',
  '.html', '.htm', '.css', '.sql', '.txt', '.csv', '.xmind', '.mmap',
] as const;

/** Bài thực hành làm trên Scratch? (để hiện chạy thử dự án, link Scratch) */
export const isScratchPlatform = (platform: string | null | undefined) => !platform || /scratch/i.test(platform);

/** Lấy mã dự án từ link Scratch: https://scratch.mit.edu/projects/123456789/ (cả /editor, /fullscreen, /embed). */
export function parseScratchProjectId(url: string | null | undefined): string | null {
  if (!url) return null;
  const m = /^(?:https?:\/\/)?(?:www\.)?scratch\.mit\.edu\/projects\/(\d{3,12})(?:[/?#].*)?$/i.exec(url.trim());
  return m ? m[1] : null;
}

export const scratchEmbedUrl = (id: string) => `https://scratch.mit.edu/projects/${id}/embed`;
export const scratchProjectUrl = (id: string) => `https://scratch.mit.edu/projects/${id}/`;

export function rubricTotal(rubric: RubricCriterion[]): number {
  return Math.round(rubric.reduce((t, r) => t + (Number(r.points) || 0), 0) * 100) / 100;
}

export function validatePractice(input: { title?: unknown; steps?: unknown; rubric?: unknown; starterUrl?: unknown }): string[] {
  const errors: string[] = [];
  if (typeof input.title !== 'string' || !input.title.trim()) errors.push('Chưa có tên bài thực hành');
  const steps = input.steps;
  if (!Array.isArray(steps) || steps.length === 0) errors.push('Cần ít nhất một bước làm');
  else if (steps.length > 30) errors.push('Tối đa 30 bước');
  else
    steps.forEach((s: Partial<PracticeStep>, i) => {
      if (!s || typeof s.title !== 'string' || !s.title.trim()) errors.push(`Bước ${i + 1}: chưa có tên bước`);
      if (s && typeof s.instruction === 'string' && s.instruction.length > 3000) errors.push(`Bước ${i + 1}: hướng dẫn quá dài`);
    });
  const rubric = input.rubric;
  if (!Array.isArray(rubric) || rubric.length === 0) errors.push('Cần ít nhất một tiêu chí chấm');
  else if (rubric.length > 20) errors.push('Tối đa 20 tiêu chí');
  else
    rubric.forEach((r: Partial<RubricCriterion>, i) => {
      if (!r || typeof r.criterion !== 'string' || !r.criterion.trim()) errors.push(`Tiêu chí ${i + 1}: chưa có nội dung`);
      if (!r || typeof r.points !== 'number' || !(r.points > 0) || r.points > 100) errors.push(`Tiêu chí ${i + 1}: điểm phải lớn hơn 0`);
    });
  if (input.starterUrl && typeof input.starterUrl === 'string' && !/^https?:\/\//i.test(input.starterUrl.trim())) errors.push('Link dự án mẫu phải bắt đầu bằng http(s)://');
  return errors;
}

/**
 * Điểm rubric → điểm thang 10. `scores[i]` là điểm tiêu chí i (bị giới hạn trong [0, points]).
 */
export function gradeRubric(rubric: RubricCriterion[], scores: (number | null | undefined)[], scale = 10): { raw: number; max: number; score: number } {
  let raw = 0;
  rubric.forEach((r, i) => {
    const v = Number(scores[i] ?? 0);
    raw += Math.max(0, Math.min(r.points, Number.isFinite(v) ? v : 0));
  });
  const max = rubricTotal(rubric);
  return { raw: Math.round(raw * 100) / 100, max, score: max > 0 ? Math.round((raw / max) * scale * 100) / 100 : 0 };
}

export interface PracticeSample {
  title: string;
  level: number;
  gradeLevel: number;
  objectives: string;
  steps: PracticeStep[];
  rubric: RubricCriterion[];
}

/** Bài mẫu Scratch theo chương trình Tin học THCS (2018) để thầy dùng ngay hoặc chỉnh sửa. */
export const PRACTICE_SAMPLES: PracticeSample[] = [
  {
    title: 'Mèo đi dạo và chào bạn',
    level: 1,
    gradeLevel: 6,
    objectives: 'Làm quen giao diện Scratch; dùng khối sự kiện, chuyển động, hiển thị; lưu và chia sẻ dự án.',
    steps: [
      { title: 'Chọn phông nền', instruction: 'Bấm biểu tượng "Chọn phông nền" ở góc phải dưới, chọn một khung cảnh ngoài trời.' },
      { title: 'Bắt đầu khi bấm lá cờ', instruction: 'Kéo khối "khi bấm vào lá cờ xanh" (nhóm Sự kiện) vào vùng lập trình của nhân vật Mèo.' },
      { title: 'Cho Mèo đi', instruction: 'Thêm khối "lặp lại 10" chứa "di chuyển 10 bước" và "đợi 0.2 giây".' },
      { title: 'Mèo chào', instruction: 'Thêm khối "nói Xin chào! trong 2 giây" sau vòng lặp.' },
      { title: 'Lưu và chia sẻ', instruction: 'Đặt tên dự án có họ tên em, bấm "Chia sẻ", sao chép đường link và nộp ở hệ thống.' },
    ],
    rubric: [
      { criterion: 'Có phông nền và nhân vật phù hợp', points: 2 },
      { criterion: 'Chương trình chạy khi bấm lá cờ xanh', points: 2 },
      { criterion: 'Dùng đúng vòng lặp để nhân vật di chuyển', points: 3 },
      { criterion: 'Nhân vật nói lời chào', points: 2 },
      { criterion: 'Đặt tên dự án đúng yêu cầu, nộp đúng hạn', points: 1 },
    ],
  },
  {
    title: 'Vẽ hình vuông và ngôi sao bằng bút vẽ',
    level: 2,
    gradeLevel: 7,
    objectives: 'Sử dụng tiện ích Bút vẽ; cấu trúc lặp; liên hệ góc quay với hình học.',
    steps: [
      { title: 'Thêm tiện ích Bút vẽ', instruction: 'Bấm nút "Thêm tiện ích" ở góc trái dưới, chọn "Bút vẽ".' },
      { title: 'Chuẩn bị', instruction: 'Khi bấm lá cờ: xoá tất cả, đi tới x: 0 y: 0, hướng về 90, đặt nét bút cỡ 3, hạ bút.' },
      { title: 'Vẽ hình vuông', instruction: 'Dùng "lặp lại 4" gồm "di chuyển 100 bước" và "xoay phải 90 độ".' },
      { title: 'Vẽ ngôi sao 5 cánh', instruction: 'Nhấc bút, di chuyển sang chỗ trống, hạ bút rồi "lặp lại 5": di chuyển 100 bước, xoay phải 144 độ.' },
      { title: 'Trang trí', instruction: 'Đổi màu bút trong mỗi lần lặp để hình có nhiều màu.' },
    ],
    rubric: [
      { criterion: 'Thêm và dùng đúng các khối Bút vẽ', points: 2 },
      { criterion: 'Hình vuông đúng (dùng vòng lặp 4 lần, góc 90°)', points: 3 },
      { criterion: 'Ngôi sao đúng (vòng lặp 5 lần, góc 144°)', points: 3 },
      { criterion: 'Chương trình gọn, có đổi màu / sáng tạo', points: 2 },
    ],
  },
  {
    title: 'Trò chơi hứng táo',
    level: 3,
    gradeLevel: 8,
    objectives: 'Điều khiển nhân vật bằng bàn phím; biến đếm điểm; cấu trúc rẽ nhánh; số ngẫu nhiên.',
    steps: [
      { title: 'Nhân vật và quả táo', instruction: 'Chọn nhân vật Bowl (cái bát) và Apple (quả táo) từ thư viện.' },
      { title: 'Điều khiển bát', instruction: 'Bát đặt ở y = -150; khi bấm phím mũi tên trái/phải thì thay đổi x một lượng -10 / 10.' },
      { title: 'Táo rơi', instruction: 'Táo xuất hiện ở x ngẫu nhiên từ -220 đến 220, y = 180, rồi liên tục thay đổi y một lượng -5.' },
      { title: 'Tạo biến Điểm', instruction: 'Tạo biến "Điểm", đặt bằng 0 khi bắt đầu. Nếu táo chạm Bowl: tăng Điểm 1 và đưa táo lên trên.' },
      { title: 'Thua cuộc', instruction: 'Nếu táo có y < -170 thì nói "Thua rồi!" và dừng tất cả.' },
    ],
    rubric: [
      { criterion: 'Điều khiển bát bằng phím mũi tên', points: 2 },
      { criterion: 'Táo rơi từ vị trí ngẫu nhiên', points: 2 },
      { criterion: 'Biến Điểm hoạt động đúng', points: 2 },
      { criterion: 'Dùng đúng câu lệnh rẽ nhánh (nếu… thì) để kiểm tra va chạm / thua', points: 3 },
      { criterion: 'Sáng tạo thêm (âm thanh, tăng tốc, mạng sống…)', points: 1 },
    ],
  },
  {
    title: 'Máy tính bỏ túi: cộng – trừ – nhân – chia',
    level: 3,
    gradeLevel: 8,
    objectives: 'Nhập dữ liệu bằng khối hỏi–đợi; biến; phép toán; rẽ nhánh kiểm tra chia cho 0.',
    steps: [
      { title: 'Nhập hai số', instruction: 'Dùng "hỏi … và đợi" hai lần, lưu "trả lời" vào biến a và b.' },
      { title: 'Chọn phép tính', instruction: 'Hỏi "Chọn phép tính (+ - * /)" và lưu vào biến pt.' },
      { title: 'Tính và thông báo', instruction: 'Dùng các khối "nếu … thì" để tính kết quả theo pt và nói kết quả.' },
      { title: 'Chia cho 0', instruction: 'Nếu pt là "/" và b = 0 thì nói "Không chia được cho 0".' },
    ],
    rubric: [
      { criterion: 'Nhập đúng hai số và phép tính', points: 3 },
      { criterion: 'Tính đúng cả 4 phép toán', points: 4 },
      { criterion: 'Xử lý trường hợp chia cho 0', points: 2 },
      { criterion: 'Giao diện, lời nhắc rõ ràng', points: 1 },
    ],
  },
  {
    title: 'Câu đố vui có tính điểm',
    level: 4,
    gradeLevel: 9,
    objectives: 'Danh sách (list); vòng lặp duyệt danh sách; so sánh chuỗi; tổ chức chương trình bằng khối tự định nghĩa.',
    steps: [
      { title: 'Tạo hai danh sách', instruction: 'Tạo danh sách "Câu hỏi" và "Đáp án", thêm ít nhất 5 câu hỏi về Tin học cùng đáp án.' },
      { title: 'Duyệt câu hỏi', instruction: 'Dùng biến i chạy từ 1 đến độ dài danh sách; hỏi phần tử thứ i của "Câu hỏi".' },
      { title: 'Chấm điểm', instruction: 'Nếu trả lời = phần tử thứ i của "Đáp án" thì tăng Điểm, ngược lại nói đáp án đúng.' },
      { title: 'Khối tự định nghĩa', instruction: 'Tạo khối "Hỏi câu số (i)" để chương trình gọn hơn.' },
      { title: 'Tổng kết', instruction: 'Cuối trò chơi nói "Em được … / … điểm" kèm lời khen phù hợp.' },
    ],
    rubric: [
      { criterion: 'Có 2 danh sách với ít nhất 5 câu', points: 2 },
      { criterion: 'Vòng lặp duyệt danh sách đúng', points: 3 },
      { criterion: 'Chấm điểm và phản hồi đúng', points: 2 },
      { criterion: 'Có khối tự định nghĩa', points: 2 },
      { criterion: 'Tổng kết và sáng tạo', points: 1 },
    ],
  },
];
