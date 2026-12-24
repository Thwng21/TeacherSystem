import { GENDER_LABEL } from '@/lib/format';
import { byName, type Plan } from './exam-plan';
import { type DocDef, DOTS, FORM_CSS, FORM_TABLES, FORM_TEMPLATES, type FormKey, FORMS, HEAD, INFO_LABEL, LIST_HEAD, SIGN } from './paper-forms';

/**
 * Giấy tờ là một MẪU chữ có chỗ điền:
 *  {{v:x}} thông tin chung (thời gian, địa điểm…), sửa trên giấy hay ở khung bên đều được
 *  {{s:x}} thông tin riêng từng em (họ tên, lớp…), tự điền
 *  {{b:table}} bảng danh sách tự sinh
 */

export type DocKey = 'meeting' | 'private' | 'confirm' | 'exam' | 'door' | 'lookup' | 'card' | 'list' | FormKey;

export interface Person {
  /** Khóa duy nhất trong danh sách (một em học hai lớp là hai dòng) */
  key: string;
  id: string;
  fullName: string;
  className: string;
  studentCode: string;
  dateOfBirth: string | null;
  gender: 'MALE' | 'FEMALE' | 'OTHER' | null;
  address: string | null;
  guardian: { relation: string; name: string } | null;
}

/** Một tờ giấy: của một em, một phòng thi hoặc một lớp */
export interface Unit {
  key: string;
  label: string;
  note: string;
  s: Record<string, string>;
  table?: string;
}

export const DOCS: Record<DocKey, DocDef> = {
  meeting: { label: 'Giấy mời họp phụ huynh', note: 'Họp cả lớp: đầu năm, sơ kết, cuối năm', file: 'Giấy mời họp phụ huynh', group: 'parent', per: 'person' },
  private: { label: 'Giấy mời gặp riêng phụ huynh', note: 'Trao đổi riêng về một em', file: 'Giấy mời phụ huynh', group: 'parent', per: 'person' },
  confirm: { label: 'Giấy xác nhận học sinh', note: 'Mỗi em một tờ', file: 'Giấy xác nhận học sinh', group: 'student', per: 'person', office: true },
  exam: { label: 'Danh sách phòng thi (ký nộp bài)', note: 'Mỗi phòng một danh sách, giám thị dùng để thu bài', file: 'Danh sách phòng thi', group: 'exam', per: 'class', exam: true, office: true },
  door: { label: 'Danh sách dán cửa phòng thi', note: 'Chỉ có tên và số báo danh, để học sinh tìm phòng', file: 'Danh sách dán cửa phòng thi', group: 'exam', per: 'class', exam: true, office: true },
  lookup: { label: 'Bảng tra số báo danh theo lớp', note: 'Phát cho giáo viên chủ nhiệm: em nào thi phòng nào', file: 'Bảng tra số báo danh', group: 'exam', per: 'class', exam: true, office: true },
  card: { label: 'Thẻ số báo danh dán bàn', note: 'Cắt rời, mỗi bàn một thẻ', file: 'Thẻ số báo danh', group: 'exam', per: 'class', exam: true, office: true },
  list: { label: 'Danh sách lớp', note: 'Có cột trống để ghi hoặc ký', file: 'Danh sách lớp', group: 'class', per: 'class' },
  ...FORMS,
};

/** Mẫu của từng khu, xếp theo nhóm */
export const docsFor = (office: boolean) => (Object.keys(DOCS) as DocKey[]).filter((k) => office || !DOCS[k].office);

export interface FieldDef {
  label: string;
  hint: string;
  /** Để trống thì bỏ hẳn khi in, không in dấu chấm */
  optional?: boolean;
  /** Nhớ cho lần sau trên máy này */
  keep?: boolean;
  helper?: 'when' | 'date';
  suggest?: string[];
}

export const FIELDS: Record<string, FieldDef> = {
  office: { label: 'Cơ quan cấp trên', hint: 'VD: UBND PHƯỜNG…', optional: true, keep: true },
  school: { label: 'Tên trường', hint: 'Tên trường', keep: true },
  number: { label: 'Số văn bản', hint: 'VD: Số: 12/GM-THCS', optional: true },
  place: { label: 'Nơi ký', hint: 'VD: Đà Nẵng', keep: true },
  signDate: { label: 'Ngày ký', hint: 'ngày … tháng … năm …', helper: 'date' },
  round: { label: 'Kỳ họp', hint: 'VD: cuối học kỳ I', suggest: ['đầu năm học', 'giữa học kỳ I', 'cuối học kỳ I', 'giữa học kỳ II', 'cuối năm học'] },
  when: { label: 'Thời gian', hint: 'Chọn giờ và ngày bên dưới', helper: 'when' },
  where: { label: 'Địa điểm', hint: 'VD: Phòng học lớp 8A1' },
  topic: { label: 'Nội dung trao đổi', hint: 'VD: tình hình học tập của học sinh', suggest: ['tình hình học tập của học sinh', 'việc chấp hành nội quy của học sinh', 'việc nghỉ học của học sinh', 'việc bồi dưỡng học sinh giỏi'] },
  phone: { label: 'Số điện thoại liên hệ', hint: 'VD: 0905 123 456', keep: true },
  reason: { label: 'Lý do xác nhận', hint: 'VD: bổ túc hồ sơ', suggest: ['bổ túc hồ sơ', 'làm thẻ xe buýt', 'xin học bổng', 'làm căn cước công dân'] },
  examName: { label: 'Tên kỳ thi', hint: 'VD: Kiểm tra cuối học kỳ I' },
  subject: { label: 'Môn thi', hint: 'VD: Toán. Thi nhiều môn thì để trống', optional: true },
  examTime: { label: 'Thời gian thi', hint: 'Chọn giờ và ngày bên dưới', optional: true, helper: 'when' },
  year: { label: 'Năm học', hint: 'VD: 2026-2027' },
  about: { label: 'Về việc', hint: 'VD: lịch nghỉ Tết Nguyên đán', suggest: ['lịch kiểm tra cuối học kỳ', 'lịch nghỉ Tết Nguyên đán', 'chấp hành nội quy trường học', 'chấp hành luật giao thông', 'phòng chống đuối nước'] },
  content: { label: 'Nội dung thông báo', hint: 'Viết ngắn gọn điều phụ huynh cần biết' },
  activity: { label: 'Tên hoạt động', hint: 'VD: tham quan Bảo tàng' },
  cost: { label: 'Chi phí', hint: 'VD: không thu', suggest: ['không thu'] },
  bring: { label: 'Đồ cần mang theo', hint: 'VD: nước uống, mũ, áo khoác' },
  deadline: { label: 'Hạn trả lời', hint: 'ngày … tháng … năm …', helper: 'date' },
  merit: { label: 'Thành tích', hint: 'VD: có nhiều tiến bộ trong học tập', suggest: ['có nhiều tiến bộ trong học tập', 'đạt kết quả cao trong học tập và rèn luyện', 'tích cực tham gia hoạt động của lớp', 'có hành động đẹp, giúp đỡ bạn bè'] },
  absent: { label: 'Thời gian nghỉ', hint: 'VD: từ ngày 21/12 đến ngày 23/12' },
  term: { label: 'Học kỳ', hint: 'VD: học kỳ I', suggest: ['học kỳ I', 'học kỳ II', 'giữa học kỳ I', 'giữa học kỳ II', 'cả năm'] },
  lesson: { label: 'Môn học', hint: 'VD: Tin học', keep: true },
  week: { label: 'Tuần', hint: 'VD: 16 (21/12 đến 26/12)' },
  month: { label: 'Tháng', hint: 'VD: 12/2026' },
  collect: { label: 'Nội dung thu', hint: 'VD: Thu hồ sơ đầu năm' },
  team: { label: 'Tổ chuyên môn', hint: 'VD: Khoa học tự nhiên', keep: true },
  teacher: { label: 'Họ tên giáo viên', hint: 'Họ tên người làm đơn', keep: true },
  signer: { label: 'Chức danh người ký', hint: 'VD: HIỆU TRƯỞNG', keep: true, suggest: ['HIỆU TRƯỞNG', 'KT. HIỆU TRƯỞNG, PHÓ HIỆU TRƯỞNG', 'GIÁO VIÊN CHỦ NHIỆM', 'GIÁO VIÊN BỘ MÔN'] },
  signerName: { label: 'Họ tên người ký', hint: 'Để trống nếu ký rồi mới ghi', optional: true, keep: true },
};

const EXAM_HEAD = `${LIST_HEAD}<p class="p-title p-up">{{v:examName}}</p><p class="p-c"><b>Năm học {{v:year}}</b></p>`;
const EXAM_WHEN = `<p class="p-c"><i>{{v:subject}}</i></p><p class="p-c"><i>{{v:examTime}}</i></p>`;

/** Phần phụ huynh cắt ra gửi lại */
export const SLIP = `<div class="p-slip"><p class="p-c"><i>Phụ huynh cắt phần dưới đây, gửi lại cho giáo viên</i></p><p class="p-c"><b>PHIẾU XÁC NHẬN</b></p><p>Tôi là: ${DOTS}${DOTS}, phụ huynh em <b>{{s:name}}</b>, lớp {{s:class}}.</p><p>Đánh dấu vào ô chọn:&nbsp;&nbsp;&nbsp;[&nbsp;&nbsp;&nbsp;] Sẽ tham dự&nbsp;&nbsp;&nbsp;&nbsp;&nbsp;[&nbsp;&nbsp;&nbsp;] Không tham dự được</p><p>Lý do hoặc ý kiến thêm: ${DOTS}${DOTS}${DOTS}</p><p class="p-r"><i>Phụ huynh ký, ghi rõ họ tên</i></p><p class="p-gap"></p></div>`;

export const TEMPLATES: Record<DocKey, string> = {
  meeting: `${HEAD}<p class="p-title">GIẤY MỜI</p><p class="p-c"><b>Họp phụ huynh học sinh {{v:round}}</b></p><p class="p-first">Kính gửi: <b>{{s:guardian}}</b> em <b>{{s:name}}</b>, học sinh lớp <b>{{s:class}}</b>.</p><p>{{v:school}} trân trọng kính mời Quý phụ huynh đến dự buổi họp phụ huynh học sinh lớp {{s:class}}.</p><p><b>Thời gian:</b> {{v:when}}.</p><p><b>Địa điểm:</b> {{v:where}}.</p><p><b>Nội dung:</b></p><p class="p-in">1. Thông báo kết quả học tập và rèn luyện của học sinh.</p><p class="p-in">2. Kế hoạch dạy học và các hoạt động của lớp trong thời gian tới.</p><p class="p-in">3. Trao đổi, thống nhất việc phối hợp giữa gia đình và nhà trường.</p><p>Sự có mặt của Quý phụ huynh góp phần quan trọng vào việc học tập của các em. Nếu không thể đến dự, xin Quý phụ huynh báo trước qua số điện thoại {{v:phone}}.</p><p>Trân trọng kính mời.</p>${SIGN}`,
  private: `${HEAD}<p class="p-title">GIẤY MỜI PHỤ HUYNH</p><p class="p-first">Kính gửi: <b>{{s:guardian}}</b> em <b>{{s:name}}</b>, học sinh lớp <b>{{s:class}}</b>.</p><p>{{v:school}} trân trọng kính mời Quý phụ huynh đến trường để trao đổi về {{v:topic}}.</p><p><b>Thời gian:</b> {{v:when}}.</p><p><b>Địa điểm:</b> {{v:where}}.</p><p>Nếu không thể đến đúng hẹn, xin Quý phụ huynh báo trước qua số điện thoại {{v:phone}} để nhà trường sắp xếp lịch khác.</p><p>Rất mong Quý phụ huynh dành thời gian đến trường. Trân trọng cảm ơn.</p>${SIGN}`,
  confirm: `${HEAD}<p class="p-title">GIẤY XÁC NHẬN HỌC SINH</p><p class="p-first">{{v:school}} xác nhận:</p><p>Em: <b class="p-up">{{s:name}}</b></p><p>Giới tính: {{s:gender}}</p><p>Ngày sinh: {{s:dob}}</p><p>Mã học sinh: {{s:code}}</p><p>Địa chỉ: {{s:address}}</p><p>Hiện là học sinh lớp <b>{{s:class}}</b>, năm học {{v:year}} của trường.</p><p>Giấy này được cấp theo đề nghị của học sinh và gia đình để {{v:reason}}.</p>${SIGN}`,
  exam: `${EXAM_HEAD}<p class="p-c"><b>DANH SÁCH THÍ SINH PHÒNG {{s:room}}</b></p><p class="p-c">{{s:place}}</p>${EXAM_WHEN}{{b:table}}<p class="p-first">Danh sách có {{s:count}} thí sinh. Có mặt: ……… Vắng: ……… Số bài: ……… Số tờ: ………</p><div class="p-two"><div><p><b>GIÁM THỊ 1</b></p><p><i>(Ký, ghi rõ họ tên)</i></p><p class="p-gap"><b>{{s:sup1}}</b></p></div><div><p><b>GIÁM THỊ 2</b></p><p><i>(Ký, ghi rõ họ tên)</i></p><p class="p-gap"><b>{{s:sup2}}</b></p></div></div>`,
  door: `${EXAM_HEAD}<p class="p-c p-big"><b>PHÒNG THI {{s:room}}</b></p><p class="p-c">{{s:place}}</p>${EXAM_WHEN}{{b:table}}<p class="p-first">Danh sách có {{s:count}} thí sinh.</p>`,
  lookup: `${EXAM_HEAD}<p class="p-c"><b>BẢNG TRA SỐ BÁO DANH VÀ PHÒNG THI LỚP {{s:class}}</b></p>${EXAM_WHEN}{{b:table}}<p class="p-first">Danh sách có {{s:count}} học sinh.</p>`,
  card: `{{b:table}}`,
  ...FORM_TEMPLATES,
  list: `${LIST_HEAD}<p class="p-title">DANH SÁCH HỌC SINH LỚP <span class="p-up">{{s:class}}</span></p><p class="p-c"><b>Năm học {{v:year}}</b></p>{{b:table}}<p class="p-first">Danh sách có {{s:count}} học sinh.</p>`,
};

/** CSS dùng chung cho xem trước, bản in và PDF */
export const PAPER_CSS = `
.paper { font-family: "Times New Roman", Tinos, Times, serif; color: #000; line-height: 1.4; }
.paper, .paper * { box-sizing: border-box; }
.paper p, .paper div { margin: 0; }
.paper p { margin-top: 0.3em; min-height: 1.4em; overflow-wrap: break-word; }
.paper .p-head { display: flex; justify-content: space-between; align-items: flex-start; gap: 1em; text-align: center; font-size: 0.92em; line-height: 1.3; }
.paper .p-head p, .paper .p-org p { margin-top: 0; min-height: 0; }
.paper .p-head .p-org { flex: 1 1 0; min-width: 0; }
.paper .p-motto { flex: 0 0 auto; white-space: nowrap; }
.paper .p-sub { margin-top: 0.5em; }
.paper .p-sub .p-motto { flex: 0 1 60%; white-space: normal; }
.paper .p-line { display: inline-block; border-bottom: 1px solid #000; padding-bottom: 1px; }
.paper .p-left { display: inline-block; text-align: center; font-size: 0.92em; line-height: 1.3; }
.paper .p-up { text-transform: uppercase; }
.paper .p-title { margin-top: 0.9em; text-align: center; font-weight: bold; font-size: 1.25em; line-height: 1.3; }
.paper .p-c { text-align: center; }
.paper .p-r { text-align: right; }
.paper .p-big { font-size: 1.7em; line-height: 1.3; }
.paper .p-in { padding-left: 1.6em; }
.paper .p-first { margin-top: 0.8em; }
.paper .p-sign { margin-top: 0.8em; margin-left: 50%; text-align: center; break-inside: avoid; }
.paper .p-sign p { margin-top: 0; }
.paper .p-gap, .paper .p-sign .p-gap { margin-top: 3.4em; }
.paper .p-slip .p-gap { margin-top: 2em; }
.paper .p-slip { margin-top: 1em; border-top: 1px dashed #000; padding-top: 0.2em; break-inside: avoid; }
.paper .p-two { display: flex; margin-top: 0.8em; min-height: 6em; text-align: center; break-inside: avoid; }
.paper .p-two > div { flex: 1 1 0; }
.paper .p-table { margin-top: 0.6em; }
.paper .p-table table { width: 100%; border-collapse: collapse; line-height: 1.25; }
.paper .p-table th, .paper .p-table td { border: 1px solid #000; padding: 0.2em 0.4em; vertical-align: middle; }
.paper .p-table tr { break-inside: avoid; }
.paper .p-table thead { display: table-header-group; }
.paper .p-table .c { text-align: center; }
.paper .p-table .n { white-space: nowrap; }
.paper .p-table table.p-cards { table-layout: fixed; }
.paper .p-table .p-cards td { height: 34mm; border: 1px dashed #000; text-align: center; }
.paper .p-cards b { display: block; font-size: 2em; line-height: 1.2; }
${FORM_CSS}`;

export const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

/** Ông/Bà theo quan hệ đã ghi trong hồ sơ; chưa có tên thì để "Quý phụ huynh" */
export function guardianLine(g: Person['guardian']): string {
  if (!g?.name) return 'Quý phụ huynh';
  const r = g.relation.normalize('NFC').trim().toLowerCase();
  const title = ['bố', 'ba', 'cha', 'ông', 'chú', 'cậu', 'anh'].includes(r) ? 'Ông' : ['mẹ', 'má', 'bà', 'cô', 'dì', 'mợ', 'thím', 'chị'].includes(r) ? 'Bà' : 'Ông/Bà';
  return `${title} ${g.name}, phụ huynh`;
}

export const dmy = (ymd: string) => ymd.split('-').reverse().join('/');
const DAYS = ['Chủ nhật', 'thứ Hai', 'thứ Ba', 'thứ Tư', 'thứ Năm', 'thứ Sáu', 'thứ Bảy'];
export const longDay = (ymd: string) => `ngày ${ymd.slice(8)} tháng ${ymd.slice(5, 7)} năm ${ymd.slice(0, 4)}`;
export const whenText = (time: string, ymd: string) =>
  [time && `${time.slice(0, 2)} giờ ${time.slice(3)}`, ymd && `${DAYS[new Date(`${ymd}T00:00:00Z`).getUTCDay()]}, ${longDay(ymd)}`].filter(Boolean).join(', ');

/** Cột chọn được của danh sách phòng thi */
export const EXAM_COLUMNS = { code: 'Mã học sinh', dob: 'Ngày sinh', gender: 'Giới tính', class: 'Lớp', paper: 'Mã đề', sheets: 'Số tờ', score: 'Điểm', sign: 'Ký nộp', note: 'Ghi chú' } as const;
export type ExamColumn = keyof typeof EXAM_COLUMNS;

export interface PaperOptions {
  /** Tên các cột trống của danh sách lớp */
  columns: string[];
  examColumns: ExamColumn[];
  plan: Plan<Person>;
  /** Tên kỳ thi in trên thẻ */
  examName: string;
  /** In trên nhãn vở */
  school: string;
  year: string;
}

const blankPerson: Person = { key: 'blank', id: 'blank', fullName: '', className: '', studentCode: '', dateOfBirth: null, gender: null, address: null, guardian: null };

/** Thẻ cắt rời, xếp `n` thẻ một hàng */
const cards = (cells: string[], n: number, cls: string) =>
  `<table class="${cls}"><tbody>${Array.from({ length: Math.ceil(cells.length / n) }, (_, i) => `<tr>${Array.from({ length: n }, (_, k) => (cells[i * n + k] === undefined ? '<td style="border:0"></td>' : `<td>${cells[i * n + k]}</td>`)).join('')}</tr>`).join('')}</tbody></table>`;
const td = (v: string | number, cls = '') => `<td${cls ? ` class="${cls}"` : ''}>${esc(String(v))}</td>`;
const table = (head: string[], rows: string[], cls = '') => `<table${cls ? ` class="${cls}"` : ''}><thead><tr>${head.map((h) => `<th>${esc(h)}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r}</tr>`).join('')}</tbody></table>`;

const INFO: Record<keyof typeof INFO_LABEL, (p: Person) => string> = {
  dob: (p) => td(p.dateOfBirth ? dmy(p.dateOfBirth) : '', 'c n'),
  gender: (p) => td(p.gender ? GENDER_LABEL[p.gender] : '', 'c'),
  code: (p) => td(p.studentCode, 'c'),
  address: (p) => td(p.address ?? ''),
  guardian: (p) => td(p.guardian?.name ?? ''),
};

const cutOut = (doc: 'label' | 'tent', rows: Person[], o: PaperOptions) =>
  doc === 'tent'
    ? cards(rows.map((p) => `<b>${esc(p.fullName)}</b>${p.className ? `Lớp ${esc(p.className)}` : ''}`), 2, 'p-labels p-tents')
    : cards(rows.map((p) => `<p class="p-c p-up"><b>${esc(o.school)}</b></p><p>Họ và tên: <b>${esc(p.fullName)}</b></p><p>Lớp: <b>${esc(p.className)}</b></p><p>Môn: ${DOTS}</p><p>Năm học: ${esc(o.year)}</p>`), 2, 'p-labels');

export function buildUnits(doc: DocKey, people: Person[], o: PaperOptions): Unit[] {
  if (DOCS[doc].per === 'once') return [{ key: 'once', label: DOCS[doc].label, note: '', s: {} }];
  if (DOCS[doc].per === 'person')
    return (people.length ? people : [blankPerson]).map((p) => ({
      key: p.key,
      label: p.fullName || 'Giấy trống',
      note: p.className,
      s: {
        name: p.fullName,
        class: p.className,
        guardian: guardianLine(p.guardian),
        code: p.studentCode,
        dob: p.dateOfBirth ? dmy(p.dateOfBirth) : '',
        gender: p.gender ? GENDER_LABEL[p.gender] : '',
        address: p.address ?? '',
      },
    }));
  const birth = (p: Person) => td(p.dateOfBirth ? dmy(p.dateOfBirth) : '', 'c n');
  const rooms = o.plan.rooms.filter((r) => r.list.length);
  if (doc === 'exam' || doc === 'door' || doc === 'card')
    return rooms.map((r) => {
      const cell = { code: (p: Person) => td(p.studentCode, 'c'), dob: birth, gender: (p: Person) => td(p.gender ? GENDER_LABEL[p.gender] : '', 'c'), class: (p: Person) => td(p.className, 'c') } as Partial<Record<ExamColumn, (p: Person) => string>>;
      const cols: ExamColumn[] = doc === 'door' ? o.examColumns.filter((c) => cell[c]) : o.examColumns;
      const tags = r.list.map((p) => `${esc(o.examName)}<b>${esc(p.sbd || '…………')}</b>${esc(p.fullName)}<br>${p.className ? `Lớp ${esc(p.className)}, ` : ''}phòng ${esc(r.label)}`);
      return {
        key: r.id,
        label: `Phòng ${r.label}`,
        note: `${r.list.length} em`,
        s: { room: r.label, count: String(r.list.length), place: r.place, sup1: r.sup1, sup2: r.sup2 },
        table:
          doc === 'card'
            ? cards(tags, 3, 'p-cards')
            : table(
                ['STT', 'SBD', 'Họ và tên', ...cols.map((c) => EXAM_COLUMNS[c])],
                r.list.map((p, k) => td(k + 1, 'c') + `<td class="c n"><b>${esc(p.sbd)}</b></td>` + td(p.fullName) + cols.map((c) => cell[c]?.(p) ?? td('')).join('')),
              ),
      };
    });
  if (doc === 'lookup') {
    const byClass = new Map<string, { p: Person & { sbd: string }; room: string }[]>();
    for (const r of rooms) for (const p of r.list) byClass.set(p.className, [...(byClass.get(p.className) ?? []), { p, room: r.label }]);
    return [...byClass]
      .sort((a, b) => a[0].localeCompare(b[0], 'vi', { numeric: true }))
      .map(([name, rows]) => ({
        key: `class${name}`,
        label: name ? `Lớp ${name}` : 'Chưa ghi lớp',
        note: `${rows.length} em`,
        s: { class: name, count: String(rows.length) },
        table: table(
          ['STT', 'Họ và tên', 'Ngày sinh', 'Số báo danh', 'Phòng thi'],
          rows.sort((a, b) => byName(a.p, b.p)).map(({ p, room }, k) => td(k + 1, 'c') + td(p.fullName) + birth(p) + `<td class="c n"><b>${esc(p.sbd)}</b></td>` + td(room, 'c')),
        ),
      }));
  }
  const spec = FORM_TABLES[doc as FormKey];
  // Biên bản, bảng trực nhật… chưa chọn lớp thì in bản trống
  if (!people.length && !TEMPLATES[doc].includes('{{b:table}}')) return [{ key: 'class', label: 'Bản trống', note: '', s: {} }];
  const groups = new Map<string, Person[]>();
  for (const p of people) groups.set(p.className, [...(groups.get(p.className) ?? []), p]);
  return [...groups].map(([name, rows]) => ({
    key: `class${name}`,
    label: name ? `Lớp ${name}` : 'Chưa ghi lớp',
    note: `${rows.length} em`,
    s: { class: name, count: String(rows.length) },
    table: doc === 'label' || doc === 'tent' ? cutOut(doc, [...rows].sort(byName), o) : spec ? table(
      ['STT', 'Họ và tên', ...spec.info.map((k) => INFO_LABEL[k]), ...spec.blanks],
      [...rows].sort(byName).map((p, k) => td(k + 1, 'c') + td(p.fullName, p.fullName.length <= 26 ? 'n' : '') + spec.info.map((i) => INFO[i](p)).join('') + spec.blanks.map(() => td('')).join('')),
      spec.cls,
    ) : table(
      ['STT', 'Họ và tên', 'Ngày sinh', 'Giới tính', ...o.columns],
      [...rows].sort(byName).map((p, k) => td(k + 1, 'c') + td(p.fullName) + td(p.dateOfBirth ? dmy(p.dateOfBirth) : '', 'c') + td(p.gender ? GENDER_LABEL[p.gender] : '', 'c') + o.columns.map(() => td('')).join('')),
    ),
  }));
}

/** Chưa ghi giám thị, vị trí phòng thì để trống, không in dấu chấm */
const blank = (k: string) => (['place', 'sup1', 'sup2'].includes(k) ? '' : DOTS);
const TOKEN = /\{\{([vsb]):(\w+)\}\}/g;
export const fieldsOf = (template: string) => Object.keys(FIELDS).filter((k) => template.includes(`{{v:${k}}}`));

/** Bản để in: điền hết chỗ trống, không còn dấu sửa */
export function renderPrint(template: string, unit: Unit, v: Record<string, string>): string {
  return template.replace(TOKEN, (_, kind: string, k: string) => {
    if (kind === 'b') return `<div class="p-table">${unit.table ?? ''}</div>`;
    if (kind === 's') return esc(unit.s[k] || blank(k));
    return esc(v[k]?.trim() || (FIELDS[k]?.optional ? '' : DOTS));
  })
    // Dòng giữa chỉ có thông tin để trống (môn thi, vị trí phòng) thì bỏ hẳn
    .replace(/<p class="p-c">(<i>)?\s*(<\/i>)?<\/p>/g, '');
}

/** Bản để sửa chung: chỗ điền là ô riêng, không xóa nhầm được */
export function renderEdit(template: string, unit: Unit, v: Record<string, string>): string {
  return template.replace(TOKEN, (_, kind: string, k: string) => {
    if (kind === 'b') return `<div class="p-table" data-b="${k}" contenteditable="false">${unit.table ?? ''}</div>`;
    if (kind === 's') return `<span data-s="${k}" contenteditable="false" title="Tự điền theo từng em. Muốn sửa cho riêng em này thì chọn “Riêng giấy này”.">${esc(unit.s[k] || blank(k))}</span>`;
    return `<span data-v="${k}" contenteditable="false"><span contenteditable="true" data-ph="${esc(FIELDS[k]?.label ?? k)}" title="${esc(FIELDS[k]?.label ?? k)}">${esc(v[k] ?? '')}</span></span>`;
  });
}

const TAGS = new Set(['P', 'DIV', 'BR', 'B', 'STRONG', 'I', 'EM', 'U', 'SPAN', 'TABLE', 'THEAD', 'TBODY', 'TR', 'TH', 'TD']);
const STYLES = ['text-align', 'font-weight', 'font-style', 'text-decoration-line'] as const;
const SAFE_CLASS = /^(p-[a-z]+|c|n)$/;

/** Chỉ giữ thẻ, lớp và kiểu chữ cho phép: nội dung này được lưu trên máy và gửi đi tạo PDF. */
function clean(node: Node, values: Record<string, string> | null): string {
  if (node.nodeType === 3) {
    const text = esc(node.nodeValue ?? '');
    // Chữ gõ tay không được thành chỗ điền
    return values ? text.replace(/\{\{/g, '{ {') : text;
  }
  if (node.nodeType !== 1) return '';
  const el = node as HTMLElement;
  if (values && el.dataset.b) return `{{b:${el.dataset.b}}}`;
  if (values && el.dataset.s) return `{{s:${el.dataset.s}}}`;
  if (values && el.dataset.v) {
    // Một thông tin nằm nhiều chỗ thì các chỗ đã được chép cho giống nhau (paper-editor)
    values[el.dataset.v] = (el.textContent ?? '').replace(/…+/g, '').replace(/\s+/g, ' ').trim();
    return `{{v:${el.dataset.v}}}`;
  }
  const inner = Array.from(el.childNodes, (c) => clean(c, values)).join('');
  if (/^(SCRIPT|STYLE)$/.test(el.tagName)) return '';
  if (!TAGS.has(el.tagName)) return inner;
  const tag = el.tagName.toLowerCase();
  if (tag === 'br') return '<br>';
  const cls = Array.from(el.classList).filter((c) => SAFE_CLASS.test(c)).join(' ');
  const style = STYLES.map((k) => [k, el.style.getPropertyValue(k)]).filter(([, x]) => x && /^[a-z0-9 -]+$/i.test(x)).map(([k, x]) => `${k}:${x}`).join(';');
  if (tag === 'span' && !cls && !style) return inner;
  return `<${tag}${cls ? ` class="${cls}"` : ''}${style ? ` style="${style}"` : ''}>${inner}</${tag}>`;
}

/** Đọc lại tờ giấy vừa sửa. shared = sửa chung: tách riêng mẫu và các thông tin chung. */
export function readPaper(root: HTMLElement, shared: boolean): { html: string; values: Record<string, string> } {
  const values: Record<string, string> = {};
  return { html: Array.from(root.childNodes, (n) => clean(n, shared ? values : null)).join(''), values };
}

export function cleanHtml(html: string): string {
  const doc = new DOMParser().parseFromString(html, 'text/html');
  return readPaper(doc.body, false).html;
}
