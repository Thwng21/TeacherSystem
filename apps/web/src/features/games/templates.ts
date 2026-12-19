import { Brain, CircleCheckBig, CloudRain, Group, Hammer, Keyboard, Layers, SpellCheck, WholeWord, ListOrdered, PartyPopper, Puzzle, ScanSearch, Shuffle, TextCursorInput, Zap, type LucideIcon } from 'lucide-react';
import { isPairLike, isQuizLike, type GameData, type GameDataMap, type GameTemplate, type GameTemplateInfo } from '@teacheros/shared';

export const TEMPLATE_ICON: Record<GameTemplate, LucideIcon> = {
  QUIZ: Zap,
  TRUE_FALSE: CircleCheckBig,
  MATCHING: Shuffle,
  MEMORY: Brain,
  SCRAMBLE: Puzzle,
  FILL_BLANK: TextCursorInput,
  ORDERING: ListOrdered,
  FLASHCARDS: Layers,
  BALLOONS: PartyPopper,
  RAIN: CloudRain,
  WHACK: Hammer,
  SPOT: ScanSearch,
  TYPE_ANSWER: Keyboard,
  SORT: Group,
  WORD_GUESS: SpellCheck,
  SENTENCE: WholeWord,
};

/** Lớp màu Tailwind theo màu của mẫu. */
export const COLOR: Record<GameTemplateInfo['color'], { bg: string; soft: string; text: string; border: string; ring: string }> = {
  sky: { bg: 'bg-sky-600', soft: 'bg-sky-100', text: 'text-sky-600', border: 'border-sky-600', ring: 'ring-sky-600/30' },
  coral: { bg: 'bg-coral-600', soft: 'bg-coral-100', text: 'text-coral-600', border: 'border-coral-600', ring: 'ring-coral-600/30' },
  leaf: { bg: 'bg-leaf-600', soft: 'bg-leaf-100', text: 'text-leaf-600', border: 'border-leaf-600', ring: 'ring-leaf-600/30' },
  sun: { bg: 'bg-amber-600', soft: 'bg-sun-100', text: 'text-amber-600', border: 'border-amber-600', ring: 'ring-amber-600/30' },
  grape: { bg: 'bg-grape-600', soft: 'bg-grape-100', text: 'text-grape-600', border: 'border-grape-600', ring: 'ring-grape-600/30' },
  teal: { bg: 'bg-teal-600', soft: 'bg-teal-100', text: 'text-teal-600', border: 'border-teal-600', ring: 'ring-teal-600/30' },
  rose: { bg: 'bg-rose-600', soft: 'bg-rose-100', text: 'text-rose-600', border: 'border-rose-600', ring: 'ring-rose-600/30' },
  amber: { bg: 'bg-amber-600', soft: 'bg-amber-100', text: 'text-amber-600', border: 'border-amber-600', ring: 'ring-amber-600/30' },
};

/** Nội dung mẫu (Tin học THCS) để thầy cô xem nhanh cách soạn hoặc dùng luôn. */
export const SAMPLE_DATA: { [K in GameTemplate]: GameDataMap[K] } = {
  QUIZ: {
    secondsPerItem: 20,
    items: [
      { prompt: 'Thiết bị nào sau đây là thiết bị VÀO?', options: ['Màn hình', 'Bàn phím', 'Máy in', 'Loa'], answer: 1, explain: 'Bàn phím đưa dữ liệu vào máy tính.' },
      { prompt: '1 byte bằng bao nhiêu bit?', options: ['4', '8', '16', '1024'], answer: 1 },
      { prompt: 'Phần mềm nào là hệ điều hành?', options: ['Microsoft Word', 'Windows', 'Scratch', 'Google Chrome'], answer: 1 },
      { prompt: 'Trong Scratch, khối lệnh "lặp lại 10 lần" thuộc nhóm nào?', options: ['Chuyển động', 'Điều khiển', 'Hiển thị', 'Âm thanh'], answer: 1 },
    ],
  },
  TRUE_FALSE: {
    secondsPerItem: 15,
    items: [
      { statement: 'RAM lưu dữ liệu ngay cả khi tắt máy.', answer: false, explain: 'RAM mất dữ liệu khi mất điện; ổ cứng mới lưu lâu dài.' },
      { statement: 'Chuột là thiết bị vào.', answer: true },
      { statement: 'Mật khẩu "123456" là mật khẩu mạnh.', answer: false, explain: 'Mật khẩu mạnh cần dài, có chữ hoa, chữ thường, số và ký hiệu.' },
      { statement: 'Thư điện tử có thể gửi kèm tệp.', answer: true },
    ],
  },
  MATCHING: {
    pairs: [
      { left: 'CPU', right: 'Bộ xử lý trung tâm' },
      { left: 'RAM', right: 'Bộ nhớ trong tạm thời' },
      { left: 'Ổ cứng', right: 'Lưu trữ dữ liệu lâu dài' },
      { left: 'Màn hình', right: 'Thiết bị ra hiển thị hình ảnh' },
    ],
  },
  MEMORY: {
    pairs: [
      { left: 'Ctrl + C', right: 'Sao chép' },
      { left: 'Ctrl + V', right: 'Dán' },
      { left: 'Ctrl + Z', right: 'Hoàn tác' },
      { left: 'Ctrl + S', right: 'Lưu tệp' },
      { left: 'Ctrl + X', right: 'Cắt' },
      { left: 'Ctrl + A', right: 'Chọn tất cả' },
    ],
  },
  SCRAMBLE: {
    items: [
      { word: 'INTERNET', hint: 'Mạng máy tính toàn cầu' },
      { word: 'MODEM', hint: 'Thiết bị kết nối mạng qua đường truyền' },
      { word: 'VIRUS', hint: 'Chương trình độc hại có thể tự lây lan' },
      { word: 'PIXEL', hint: 'Điểm ảnh nhỏ nhất trên màn hình' },
    ],
  },
  FILL_BLANK: {
    items: [
      { text: 'Máy tính gồm các thiết bị [vào], thiết bị [ra], bộ xử lý và bộ nhớ.' },
      { text: 'Đơn vị nhỏ nhất để lưu trữ thông tin là [bit].' },
      { text: 'Trình duyệt web dùng để truy cập các [trang web|website] trên Internet.' },
    ],
  },
  ORDERING: {
    items: [
      { prompt: 'Sắp xếp các bước gửi một thư điện tử', steps: ['Đăng nhập hộp thư', 'Chọn "Soạn thư"', 'Nhập địa chỉ người nhận và tiêu đề', 'Viết nội dung thư', 'Nhấn "Gửi"'] },
      { prompt: 'Sắp xếp các bước của thuật toán pha trà', steps: ['Đun sôi nước', 'Cho trà vào ấm', 'Rót nước sôi vào ấm', 'Đợi 3 phút', 'Rót trà ra cốc'] },
    ],
  },
  FLASHCARDS: {
    cards: [
      { front: 'Thuật toán là gì?', back: 'Dãy hữu hạn các bước rõ ràng để giải quyết một bài toán.' },
      { front: 'Ba cấu trúc điều khiển cơ bản', back: 'Tuần tự, rẽ nhánh, lặp.' },
      { front: 'Phần cứng là gì?', back: 'Các thiết bị vật lý cấu thành máy tính.' },
    ],
  },
  BALLOONS: {
    secondsPerItem: 12,
    items: [
      { prompt: 'Thiết bị nào là thiết bị VÀO?', options: ['Màn hình', 'Bàn phím', 'Máy in', 'Loa'], answer: 1 },
      { prompt: '1 byte = ? bit', options: ['4', '8', '16', '1024'], answer: 1 },
      { prompt: 'Phím tắt sao chép', options: ['Ctrl + C', 'Ctrl + V', 'Ctrl + X', 'Ctrl + Z'], answer: 0 },
      { prompt: 'Hệ điều hành là', options: ['Word', 'Windows', 'Scratch', 'Chrome'], answer: 1 },
    ],
  },
  RAIN: {
    secondsPerItem: 12,
    items: [
      { prompt: 'Đơn vị nhỏ nhất lưu thông tin', options: ['bit', 'byte', 'KB', 'MB'], answer: 0 },
      { prompt: 'Thiết bị RA', options: ['Chuột', 'Bàn phím', 'Màn hình', 'Micro'], answer: 2 },
      { prompt: 'Bộ nhớ mất dữ liệu khi tắt máy', options: ['RAM', 'ROM', 'Ổ cứng', 'USB'], answer: 0 },
    ],
  },
  WHACK: {
    secondsPerItem: 10,
    items: [
      { prompt: 'Phím tắt dán', options: ['Ctrl + V', 'Ctrl + C', 'Ctrl + S', 'Ctrl + A'], answer: 0 },
      { prompt: 'Phím tắt lưu tệp', options: ['Ctrl + Z', 'Ctrl + S', 'Ctrl + P', 'Ctrl + X'], answer: 1 },
      { prompt: 'Phím tắt hoàn tác', options: ['Ctrl + Y', 'Ctrl + A', 'Ctrl + Z', 'Ctrl + V'], answer: 2 },
    ],
  },
  SPOT: {
    secondsPerItem: 15,
    pairs: [
      { left: 'CPU', right: 'Bộ xử lý trung tâm' },
      { left: 'RAM', right: 'Bộ nhớ tạm thời' },
      { left: 'Ổ cứng', right: 'Lưu trữ lâu dài' },
      { left: 'Màn hình', right: 'Hiển thị hình ảnh' },
      { left: 'Bàn phím', right: 'Nhập chữ và số' },
      { left: 'Loa', right: 'Phát âm thanh' },
      { left: 'Máy in', right: 'In ra giấy' },
      { left: 'Chuột', right: 'Trỏ và nhấp chọn' },
    ],
  },
  TYPE_ANSWER: {
    secondsPerItem: 20,
    ignoreAccents: true,
    items: [
      { prompt: 'Thiết bị dùng để gõ chữ vào máy tính?', answer: 'bàn phím|keyboard' },
      { prompt: '1 byte bằng bao nhiêu bit?', answer: '8|tám' },
      { prompt: 'Phím tắt dùng để sao chép?', answer: 'Ctrl + C|Ctrl+C|Ctrl C' },
      { prompt: 'Bộ nhớ bị mất dữ liệu khi tắt máy là bộ nhớ gì?', answer: 'RAM|bộ nhớ trong', explain: 'RAM là bộ nhớ tạm thời.' },
    ],
  },
  SORT: {
    secondsPerItem: 8,
    groups: [
      { name: 'Thiết bị vào', items: ['Bàn phím', 'Chuột', 'Micro', 'Máy quét', 'Webcam'] },
      { name: 'Thiết bị ra', items: ['Màn hình', 'Loa', 'Máy in', 'Tai nghe', 'Máy chiếu'] },
    ],
  },
  WORD_GUESS: {
    secondsPerItem: 60,
    lives: 5,
    items: [
      { hint: 'Thiết bị dùng để gõ chữ vào máy tính', answer: 'Bàn phím' },
      { hint: 'Mạng máy tính toàn cầu', answer: 'Internet' },
      { hint: 'Dãy hữu hạn các bước để giải quyết một bài toán', answer: 'Thuật toán' },
      { hint: 'Chương trình độc hại có thể tự lây lan', answer: 'Virus' },
    ],
  },
  SENTENCE: {
    secondsPerItem: 30,
    items: [
      { prompt: 'Định nghĩa thuật toán', sentence: 'Thuật toán là một dãy hữu hạn các bước' },
      { prompt: 'Tôi đang học lập trình.', sentence: 'I am learning to code.' },
      { prompt: 'Ba cấu trúc điều khiển cơ bản', sentence: 'tuần tự / rẽ nhánh / và / lặp' },
    ],
  },
};

export function emptyData(t: GameTemplate): GameData {
  switch (t) {
    case 'BALLOONS':
    case 'RAIN':
    case 'WHACK':
      return { secondsPerItem: 12, items: [{ prompt: '', options: ['', '', '', ''], answer: 0 }] };
    case 'TYPE_ANSWER':
      return { secondsPerItem: 20, ignoreAccents: true, items: [{ prompt: '', answer: '' }] };
    case 'SORT':
      return { secondsPerItem: 8, groups: [{ name: '', items: [''] }, { name: '', items: [''] }] };
    case 'WORD_GUESS':
      return { secondsPerItem: 60, lives: 5, items: [{ hint: '', answer: '' }] };
    case 'SENTENCE':
      return { secondsPerItem: 30, items: [{ prompt: '', sentence: '' }] };
    case 'SPOT':
      return { secondsPerItem: 15, pairs: [{ left: '', right: '' }, { left: '', right: '' }, { left: '', right: '' }] };
    case 'QUIZ':
      return { secondsPerItem: 20, items: [{ prompt: '', options: ['', '', '', ''], answer: 0 }] };
    case 'TRUE_FALSE':
      return { secondsPerItem: 15, items: [{ statement: '', answer: true }] };
    case 'MATCHING':
    case 'MEMORY':
      return { pairs: [{ left: '', right: '' }, { left: '', right: '' }] };
    case 'SCRAMBLE':
      return { items: [{ word: '', hint: '' }] };
    case 'FILL_BLANK':
      return { items: [{ text: '' }] };
    case 'ORDERING':
      return { items: [{ prompt: '', steps: ['', '', ''] }] };
    case 'FLASHCARDS':
      return { cards: [{ front: '', back: '' }] };
  }
}

// ───────────────────── Dán nhanh nội dung từ văn bản ─────────────────────

export const BULK_HELP: Record<GameTemplate, { hint: string; example: string }> = {
  QUIZ: {
    hint: 'Mỗi câu một khối, cách nhau bởi một dòng trống. Dòng đầu là câu hỏi, các dòng sau là phương án; đánh dấu * trước đáp án đúng.',
    example: 'Thiết bị nào là thiết bị vào?\nMàn hình\n*Bàn phím\nMáy in\n\n1 byte bằng bao nhiêu bit?\n4\n*8\n16',
  },
  TRUE_FALSE: { hint: 'Mỗi dòng: Đ | nhận định  hoặc  S | nhận định', example: 'S | RAM lưu dữ liệu khi tắt máy\nĐ | Chuột là thiết bị vào' },
  MATCHING: { hint: 'Mỗi dòng một cặp: vế trái | vế phải', example: 'CPU | Bộ xử lý trung tâm\nRAM | Bộ nhớ trong' },
  MEMORY: { hint: 'Mỗi dòng một cặp thẻ: thẻ A | thẻ B (tối đa 12 cặp)', example: 'Ctrl + C | Sao chép\nCtrl + V | Dán' },
  SCRAMBLE: { hint: 'Mỗi dòng: TỪ KHÓA | gợi ý', example: 'INTERNET | Mạng máy tính toàn cầu\nPIXEL | Điểm ảnh' },
  FILL_BLANK: { hint: 'Mỗi dòng một câu; đặt từ cần điền trong [ngoặc vuông]. Nhiều đáp án chấp nhận: [RAM|bộ nhớ trong]', example: 'Đơn vị nhỏ nhất của thông tin là [bit].\nMáy tính gồm thiết bị [vào] và thiết bị [ra].' },
  ORDERING: {
    hint: 'Mỗi bài một khối, cách nhau bởi dòng trống. Dòng đầu là yêu cầu, các dòng sau là các bước theo ĐÚNG thứ tự.',
    example: 'Các bước gửi thư điện tử\nĐăng nhập hộp thư\nSoạn thư\nNhấn Gửi',
  },
  FLASHCARDS: { hint: 'Mỗi dòng: mặt trước | mặt sau', example: 'Thuật toán là gì? | Dãy các bước giải quyết bài toán' },
  BALLOONS: {
    hint: 'Giống Đố vui nhanh: mỗi câu một khối, cách nhau bởi dòng trống. Dòng đầu là câu hỏi, các dòng sau là phương án; đánh dấu * trước đáp án đúng. Phương án nên ngắn để vừa quả bóng.',
    example: 'Thiết bị vào?\nMàn hình\n*Bàn phím\nMáy in\n\n1 byte = ? bit\n4\n*8\n16',
  },
  RAIN: {
    hint: 'Giống Đố vui nhanh: mỗi câu một khối, cách nhau bởi dòng trống; đánh dấu * trước đáp án đúng. Phương án nên ngắn.',
    example: 'Thiết bị ra?\nChuột\n*Màn hình\nBàn phím',
  },
  WHACK: {
    hint: 'Giống Đố vui nhanh: mỗi câu một khối, cách nhau bởi dòng trống; đánh dấu * trước đáp án đúng. Phương án nên thật ngắn (1–4 từ).',
    example: 'Phím tắt dán?\n*Ctrl + V\nCtrl + C\nCtrl + S',
  },
  SPOT: { hint: 'Mỗi dòng một cặp: từ / khái niệm | thẻ cần tìm (thẻ ngắn, không trùng nhau). Nên có từ 6 cặp trở lên.', example: 'CPU | Bộ xử lý trung tâm\nRAM | Bộ nhớ tạm thời\nLoa | Phát âm thanh' },
  TYPE_ANSWER: {
    hint: 'Mỗi dòng: câu hỏi | đáp án | cách viết khác (nếu có)… Đáp án nên ngắn: một từ, một cụm hoặc một con số.',
    example: 'Thiết bị dùng để gõ chữ? | bàn phím | keyboard\n1 byte bằng bao nhiêu bit? | 8 | tám',
  },
  SORT: {
    hint: 'Mỗi nhóm một dòng: Tên nhóm: thẻ 1; thẻ 2; thẻ 3… (2–4 nhóm, thẻ không trùng nhau).',
    example: 'Thiết bị vào: Bàn phím; Chuột; Micro; Máy quét\nThiết bị ra: Màn hình; Loa; Máy in; Tai nghe',
  },
  WORD_GUESS: { hint: 'Mỗi dòng: TỪ CẦN ĐOÁN | gợi ý. Từ nên ngắn (tối đa 40 ký tự), có thể có dấu và dấu cách.', example: 'Bàn phím | Thiết bị dùng để gõ chữ\nInternet | Mạng máy tính toàn cầu' },
  SENTENCE: {
    hint: 'Mỗi dòng: gợi ý | câu đúng (có thể bỏ gợi ý). Các mảnh tự tách theo dấu cách; muốn mảnh nhiều chữ (hoặc tiếng Trung) thì ngăn bằng dấu /.',
    example: 'Tôi đang học lập trình. | I am learning to code.\nBa cấu trúc điều khiển | tuần tự / rẽ nhánh / và / lặp\nTôi là học sinh | 我 / 是 / 学生',
  },
};

const splitPipe = (line: string) => {
  const i = line.indexOf('|');
  return i < 0 ? [line.trim(), ''] : [line.slice(0, i).trim(), line.slice(i + 1).trim()];
};
/** Bỏ thứ AI hay tự thêm: số thứ tự đầu dòng ("1. ", "2) "), gạch đầu dòng "- ", dòng ``` */
const lines = (s: string) =>
  s
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l && !/^```/.test(l))
    .map((l) => l.replace(/^(\d{1,3}[.)]|-)\s+/, '').trim())
    .filter(Boolean);
const blocks = (s: string) =>
  s
    .split(/\r?\n\s*\r?\n/)
    .map((b) => lines(b))
    .filter((b) => b.length);

/** Chuyển văn bản dán vào thành dữ liệu trò chơi; trả về danh sách mục để NỐI thêm. */
export function parseBulk(t: GameTemplate, text: string): unknown[] {
  switch (t) {
    case 'QUIZ':
    case 'BALLOONS':
    case 'RAIN':
    case 'WHACK':
      return blocks(text).map(([prompt, ...opts]) => {
        const answer = Math.max(0, opts.findIndex((o) => o.startsWith('*')));
        return { prompt, options: opts.map((o) => o.replace(/^\*\s*/, '')).slice(0, 6), answer };
      });
    case 'TRUE_FALSE':
      return lines(text).map((l) => {
        const [flag, statement] = splitPipe(l);
        return { statement: statement || flag, answer: !/^(s|sai|f|false)$/i.test(flag) };
      });
    case 'MATCHING':
    case 'MEMORY':
    case 'SPOT':
      return lines(text).map((l) => {
        const [left, right] = splitPipe(l);
        return { left, right };
      });
    case 'SCRAMBLE':
      return lines(text).map((l) => {
        const [word, hint] = splitPipe(l);
        return { word: word.toLocaleUpperCase('vi'), hint };
      });
    case 'FILL_BLANK':
      return lines(text).map((l) => ({ text: l }));
    case 'SORT':
      return lines(text).map((l) => {
        const i = l.search(/[:|]/);
        const name = i < 0 ? l : l.slice(0, i).trim();
        const rest = i < 0 ? '' : l.slice(i + 1);
        return { name, items: rest.split(/[;,]/).map((x) => x.trim()).filter(Boolean) };
      });
    case 'WORD_GUESS':
      return lines(text).map((l) => {
        const [answer, hint] = splitPipe(l);
        return { answer, hint };
      });
    case 'SENTENCE':
      return lines(text).map((l) => {
        const [a, b] = splitPipe(l);
        return b ? { prompt: a, sentence: b } : { prompt: '', sentence: a };
      });
    case 'TYPE_ANSWER':
      return lines(text).map((l) => {
        const [prompt, ...ans] = l.split('|').map((x) => x.trim());
        return { prompt, answer: ans.filter(Boolean).join('|') };
      });
    case 'ORDERING':
      return blocks(text).map(([prompt, ...steps]) => ({ prompt, steps }));
    case 'FLASHCARDS':
      return lines(text).map((l) => {
        const [front, back] = splitPipe(l);
        return { front, back };
      });
  }
}

/** Tên khóa chứa danh sách mục theo mẫu. */
export function listKey(t: GameTemplate): 'items' | 'pairs' | 'cards' | 'groups' {
  return isPairLike(t) ? 'pairs' : t === 'FLASHCARDS' ? 'cards' : t === 'SORT' ? 'groups' : 'items';
}

// ───────────────────── Prompt cho AI soạn trò chơi ─────────────────────

/** Yêu cầu nội dung riêng cho từng mẫu, để AI soạn đúng "chất" của trò chơi. */
const AI_CONTENT: Record<GameTemplate, string> = {
  QUIZ: 'câu hỏi trắc nghiệm, mỗi câu 4 phương án, chỉ 1 đáp án đúng; phương án sai phải hợp lý (lỗi học sinh hay mắc), không dùng "Tất cả đều đúng"',
  TRUE_FALSE: 'nhận định Đúng/Sai, khoảng một nửa đúng một nửa sai; nhận định sai nên nhắm vào quan niệm sai phổ biến của học sinh',
  MATCHING: 'cặp ghép đôi (thuật ngữ — ý nghĩa, thiết bị — chức năng…); vế phải không trùng nhau',
  MEMORY: 'cặp thẻ (tối đa 12 cặp); cả hai vế thật ngắn để vừa thẻ',
  SCRAMBLE: 'từ khóa (1–2 từ, không quá 15 chữ cái, viết IN HOA) kèm gợi ý ngắn',
  FILL_BLANK: 'câu điền khuyết; từ cần điền là từ khóa quan trọng; nếu có nhiều cách viết thì ghi [cách 1|cách 2]',
  ORDERING: 'bài sắp xếp thứ tự, mỗi bài 4–7 bước có trình tự rõ ràng, duy nhất',
  FLASHCARDS: 'thẻ ghi nhớ: mặt trước là câu hỏi/thuật ngữ, mặt sau là câu trả lời ngắn gọn',
  BALLOONS: 'câu hỏi trắc nghiệm NGẮN để đọc nhanh, mỗi câu 4 phương án RẤT NGẮN (1–4 từ, vừa trên quả bóng), chỉ 1 đáp án đúng',
  RAIN: 'câu hỏi trắc nghiệm NGẮN, mỗi câu 4 phương án RẤT NGẮN (1–4 từ), chỉ 1 đáp án đúng',
  WHACK: 'câu hỏi trắc nghiệm NGẮN, mỗi câu 3–4 phương án CỰC NGẮN (1–3 từ), chỉ 1 đáp án đúng',
  SPOT: 'cặp "khái niệm | thẻ cần tìm"; thẻ vế phải ngắn (tối đa 6 từ) và KHÔNG được trùng nhau; nên từ 8 cặp trở lên',
  SORT: 'bài phân loại gồm 2–4 nhóm rõ ràng, không chồng lấn; mỗi nhóm 4–8 thẻ ngắn (1–5 từ); thẻ không trùng nhau, mỗi thẻ chỉ thuộc đúng một nhóm',
  WORD_GUESS: 'ô chữ: từ khóa quan trọng của bài (1–3 từ, tối đa 20 chữ cái) kèm gợi ý rõ ràng đủ để đoán, không chứa chính từ đó',
  SENTENCE: 'câu cần ghép: định nghĩa, quy tắc, câu mẫu ngữ pháp hay cú pháp lệnh quan trọng, mỗi câu 4–12 mảnh, chỉ có MỘT thứ tự đúng; gợi ý là nghĩa tiếng Việt hoặc yêu cầu ngắn',
  TYPE_ANSWER: 'câu hỏi trả lời ngắn: đáp án chỉ là một từ, một cụm từ hoặc một con số rõ ràng, duy nhất; liệt kê thêm các cách viết khác vẫn được chấp nhận (viết tắt, tiếng Anh, chữ số/chữ)',
};

/** Prompt để thầy cô dán vào ChatGPT / Gemini / Claude… rồi dán kết quả vào "Dán nhanh". */
export function gamePrompt(t: GameTemplate, info: GameTemplateInfo, o: { topic: string; grade: string; count: number; level: string }): string {
  const help = BULK_HELP[t];
  return [
    `Bạn là giáo viên giỏi, hãy soạn nội dung cho trò chơi học tập "${info.name}" (${info.tagline.toLowerCase()}).`,
    '',
    `- Chủ đề / bài học: ${o.topic.trim() || '(thầy cô ghi chủ đề vào đây)'}`,
    o.grade.trim() ? `- Đối tượng: học sinh ${o.grade.trim()}` : null,
    `- Số lượng: ${o.count} ${t === 'ORDERING' ? 'bài' : isPairLike(t) ? 'cặp' : t === 'FLASHCARDS' || t === 'SORT' ? 'thẻ (tổng cộng)' : t === 'SCRAMBLE' ? 'từ' : t === 'WORD_GUESS' ? 'ô chữ' : 'câu'}`,
    `- Mức độ: ${o.level}`,
    `- Nội dung: ${AI_CONTENT[t]}.`,
    '- Kiến thức chính xác, đúng chương trình, dùng tiếng Việt chuẩn, ngắn gọn, phù hợp lứa tuổi.',
    '',
    'ĐỊNH DẠNG BẮT BUỘC (để dán thẳng vào phần mềm):',
    help.hint,
    '',
    'Ví dụ đúng định dạng:',
    help.example,
    '',
    'Chỉ trả về nội dung theo đúng định dạng trên: không đánh số thứ tự, không tiêu đề, không giải thích, không dùng markdown hay ký hiệu ```.',
  ]
    .filter((l): l is string => l !== null)
    .join('\n');
}

/** Mẫu có đặt thời gian mỗi câu. */
export function isTimed(t: GameTemplate) {
  return isQuizLike(t) || t === 'TRUE_FALSE' || t === 'SPOT' || t === 'TYPE_ANSWER' || t === 'SORT' || t === 'WORD_GUESS' || t === 'SENTENCE';
}
