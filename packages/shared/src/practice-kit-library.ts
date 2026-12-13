/**
 * Thư viện phiếu thực hành: phiếu soạn chi tiết (lớp 6–9) + phiếu dựng tự động từ danh mục bài học (các lớp còn lại),
 * để mọi bài trong Kho học liệu đều có phiếu giao được ngay.
 */
import { LIB_LESSONS, type LibLesson } from './library-catalog';
import { kit, type PracticeKit } from './practice-kits';
import { KITS_6_7 } from './practice-kits-6-7';
import { KITS_8_9 } from './practice-kits-8-9';

const HANDMADE: PracticeKit[] = [...KITS_6_7, ...KITS_8_9];
const handmadeBySlug = new Map(HANDMADE.map((k) => [k.lessonSlug, k]));

function toolFor(l: LibLesson): { platform: string; ext: string } {
  if (l.sample?.lang === 'python' || (l.topic === 'F' && l.grade >= 10)) return { platform: 'Python', ext: '.py' };
  if (l.sample?.lang === 'html' || (l.grade === 12 && l.topic === 'E')) return { platform: 'HTML/CSS', ext: '.html' };
  if (l.sample?.lang === 'sql' || (l.grade === 11 && l.topic === 'E')) return { platform: 'Cơ sở dữ liệu (SQL)', ext: '.sql' };
  if (l.topic === 'F' && l.grade <= 9) return { platform: 'Scratch', ext: '.sb3' };
  const t = l.title.toLowerCase();
  if (/trình chiếu|trang chiếu/.test(t)) return { platform: 'PowerPoint', ext: '.pptx' };
  if (/bảng tính|hàm|countif|sumif/.test(t)) return { platform: 'Excel', ext: '.xlsx' };
  if (/soạn thảo|văn bản/.test(t)) return { platform: 'Word', ext: '.docx' };
  if (/đồ hoạ|hình ảnh đồ hoạ|đối tượng đồ hoạ/.test(t)) return { platform: 'Phần mềm đồ hoạ (Inkscape)', ext: '.png' };
  if (/internet|tìm kiếm|website|trang web|thư điện tử/.test(t)) return { platform: 'Trình duyệt web', ext: '.docx' };
  return { platform: 'Phiếu học tập', ext: '.docx' };
}

/** Các bước làm theo công cụ cho một nhiệm vụ trong danh mục. */
function stepsFor(platform: string, task: string, young: boolean): string[] {
  switch (platform) {
    case 'Python':
      return [
        'Đọc kĩ yêu cầu, ghi ra giấy: dữ liệu vào (Input) là gì, kết quả ra (Output) là gì.',
        'Mở Thonny/IDLE (hoặc trang Python trực tuyến), tạo tệp mới.',
        `Viết chương trình: ${task}`,
        'Chạy thử (F5) với ít nhất 3 bộ dữ liệu, trong đó có 1 trường hợp đặc biệt (số 0, số âm, dãy rỗng…).',
        'Thêm chú thích (#) giải thích các dòng quan trọng.',
      ];
    case 'HTML/CSS':
      return [
        'Mở Notepad++/VS Code (hoặc trang soạn HTML trực tuyến), tạo tệp index.html.',
        `Thực hiện: ${task}`,
        'Mở tệp bằng trình duyệt để xem kết quả; sửa và tải lại (F5) cho tới khi đúng.',
        'Kiểm tra thẻ đóng/mở đầy đủ, thụt lề rõ ràng.',
      ];
    case 'Cơ sở dữ liệu (SQL)':
      return [
        'Mở phần mềm quản trị CSDL thầy/cô chỉ định (SQLite Browser, MySQL Workbench hoặc Access).',
        `Thực hiện: ${task}`,
        'Chạy câu lệnh, kiểm tra kết quả trả về có đúng mong đợi không.',
        'Lưu các câu lệnh vào tệp .sql (mỗi lệnh có chú thích -- giải thích).',
      ];
    case 'Scratch':
      return [
        'Mở Scratch (scratch.mit.edu hoặc bản cài trên máy).',
        young ? `Làm theo yêu cầu: ${task}` : `Lập trình: ${task}`,
        'Bấm lá cờ xanh để chạy thử; sửa cho tới khi chạy đúng.',
        young ? 'Gọi thầy/cô hoặc bạn bên cạnh xem chương trình của em.' : 'Thử thêm một ý tưởng của riêng em (âm thanh, nhân vật, điều kiện mới).',
      ];
    case 'Phiếu học tập':
      return [`Thực hiện: ${task}`, 'Trình bày câu trả lời rõ ràng, có ví dụ minh hoạ.', 'Đọc lại và tự kiểm tra trước khi nộp.'];
    default:
      return [`Mở ${platform}.`, `Thực hiện: ${task}`, 'Kiểm tra lại kết quả, chỉnh sửa cho đẹp và đúng yêu cầu.', 'Lưu bài (Ctrl+S) đúng tên quy định.'];
  }
}

function autoKit(l: LibLesson): PracticeKit {
  const { platform, ext } = toolFor(l);
  const young = l.grade <= 5;
  const bai = `Bai${l.no || ''}`;
  const tasks = (l.tasks.length ? l.tasks : [`Tóm tắt nội dung chính của bài "${l.title}" và nêu 2 ví dụ thực tế.`]).map((t) => [t.length > 70 ? t.slice(0, 67).trimEnd() + '…' : t, stepsFor(platform, t, young)] as [string, string[]]);
  tasks.push(['Tự đánh giá', ['Ghi vào ô "Lời nhắn cho thầy cô": em đã làm được gì, phần nào còn khó.']]);
  const sims = l.sims.length ? ' Có mô phỏng từng bước trong Kho học liệu để học sinh xem lại.' : '';
  return kit(
    l.slug,
    {
      title: `Thực hành: ${l.title}`,
      platform,
      minutes: young ? 35 : 45,
      level: l.topic === 'F' ? 3 : 2,
      objectives: l.summary,
      prepare: `Kiểm tra máy có ${platform}. Đọc trước nội dung bài trong Kho học liệu.${sims}`,
      submit:
        platform === 'Scratch'
          ? 'Bấm "Chia sẻ" trên Scratch và dán link dự án vào ô "Link", hoặc Tệp → Lưu về máy tính rồi chọn file .sb3 để nộp.'
          : `Lưu bài với tên HoTen_Lop_${bai}${ext}, chọn file ở ô "File sản phẩm" rồi bấm "Nộp bài". Làm trên giấy thì chụp ảnh rõ để nộp.`,
    },
    tasks,
    l.tasks.length > 1
      ? [['Hoàn thành đúng phần 1', 4], ['Hoàn thành đúng phần 2', 4], ['Trình bày, tự đánh giá, nộp đúng quy định', 2]]
      : [['Hoàn thành đúng yêu cầu', 6], ['Kiểm tra, trình bày rõ ràng', 2], ['Tự đánh giá, nộp đúng quy định', 2]],
  );
}

export interface LibraryKit extends PracticeKit {
  /** true = soạn chi tiết; false = dựng tự động từ danh mục */
  detailed: boolean;
  lessonNo: string;
  lessonTitle: string;
  term: 1 | 2;
}

/** Mọi bài trong danh mục (lớp 3–12), theo đúng thứ tự chương trình. */
export const PRACTICE_KITS: LibraryKit[] = LIB_LESSONS.map((l) => {
  const h = handmadeBySlug.get(l.slug);
  return { ...(h ?? autoKit(l)), detailed: !!h, lessonNo: l.no, lessonTitle: l.title, term: l.term };
});

const byKey = new Map(PRACTICE_KITS.map((k) => [k.key, k]));
export const getPracticeKit = (key: string | null | undefined) => (key ? byKey.get(key) : undefined);
export const practiceKitsOfGrade = (grade: number) => PRACTICE_KITS.filter((k) => k.grade === grade);
