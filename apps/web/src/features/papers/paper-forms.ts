/**
 * Các mẫu phiếu dùng ở trường. Mẫu là chữ có chỗ điền, quy ước ở paper-model.ts.
 *  per: 'person' mỗi em một giấy, 'class' mỗi lớp một giấy, 'once' giấy chung không cần chọn học sinh
 */

export const DOTS = '……………………';

export const GROUPS = {
  parent: 'Gửi phụ huynh',
  student: 'Học sinh',
  class: 'Sổ sách của lớp',
  minutes: 'Biên bản và chuyên môn',
  exam: 'Thi và kiểm tra',
} as const;

export interface DocDef {
  label: string;
  note: string;
  file: string;
  group: keyof typeof GROUPS;
  per: 'person' | 'class' | 'once';
  /** Có phần xếp phòng thi */
  exam?: boolean;
  /** Chỉ giáo vụ dùng */
  office?: boolean;
}

export const HEAD = `<div class="p-head"><div class="p-org"><p class="p-up">{{v:office}}</p><p class="p-up"><b>{{v:school}}</b></p></div><div class="p-motto"><p><b>CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</b></p><p><b class="p-line">Độc lập - Tự do - Hạnh phúc</b></p></div></div><div class="p-head p-sub"><div class="p-org"><p>{{v:number}}</p></div><div class="p-motto"><p><i>{{v:place}}, {{v:signDate}}</i></p></div></div>`;
export const SIGN = `<div class="p-sign"><p class="p-up"><b>{{v:signer}}</b></p><p><i>(Ký, ghi rõ họ tên)</i></p><p class="p-gap"><b>{{v:signerName}}</b></p></div>`;
export const LIST_HEAD = `<div class="p-org p-left"><p class="p-up">{{v:office}}</p><p class="p-up"><b>{{v:school}}</b></p></div>`;

/** Đầu đơn: chỉ quốc hiệu, tiêu ngữ */
const MOTTO = `<p class="p-c"><b>CỘNG HÒA XÃ HỘI CHỦ NGHĨA VIỆT NAM</b></p><p class="p-c p-tight"><b class="p-line">Độc lập - Tự do - Hạnh phúc</b></p>`;
const DATE = `<p class="p-r"><i>{{v:place}}, ngày …… tháng …… năm ………</i></p>`;
/** Dòng kẻ chấm để viết tay, có hoặc không có chữ đầu dòng */
const ask = (text: string, more = 0) => `<p class="p-fill">${text}</p>` + '<p class="p-fill"></p>'.repeat(more);
/** Các ô ký tên xếp ngang */
const signs = (...who: string[]) => `<div class="p-two">${who.map((w) => `<div><p><b>${w}</b></p><p><i>(Ký, ghi rõ họ tên)</i></p><p class="p-gap"></p></div>`).join('')}</div>`;
const grid = (head: string[], rows: string[][], cls = 'p-write') =>
  `<div class="p-table"><table class="${cls}"><thead><tr>${head.map((h) => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${head.map((_, i) => `<td>${r[i] ?? ''}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;
const empty = (n: number) => Array.from({ length: n }, (): string[] => []);
const title = (t: string, sub = '') => `<p class="p-title">${t}</p>${sub ? `<p class="p-c"><b>${sub}</b></p>` : ''}`;
const box = '[&nbsp;&nbsp;&nbsp;]';
const PUPIL = `<p class="p-first">Em là: <b>{{s:name}}</b>, sinh ngày {{s:dob}}, học sinh lớp <b>{{s:class}}</b>, {{v:school}}.</p>`;
const TO_PARENT = `<p class="p-first">Kính gửi: <b>{{s:guardian}}</b> em <b>{{s:name}}</b>, học sinh lớp <b>{{s:class}}</b>.</p>`;
const REPLY = (inner: string) => `<div class="p-slip"><p class="p-c"><i>Phụ huynh cắt phần dưới đây, gửi lại cho giáo viên</i></p><p>Tôi là: ${DOTS}${DOTS}, phụ huynh em <b>{{s:name}}</b>, lớp {{s:class}}.</p>${inner}<p class="p-r"><i>Phụ huynh ký, ghi rõ họ tên</i></p><p class="p-gap"></p></div>`;

const FORM_DEFS = {
  // ───────── Gửi phụ huynh ─────────
  report: { label: 'Phiếu liên lạc kết quả học tập', note: 'Bảng môn học để ghi điểm và nhận xét từng em', group: 'parent', per: 'person' },
  notice: { label: 'Thông báo gửi phụ huynh', note: 'Lịch nghỉ, lịch kiểm tra, việc cần phối hợp', group: 'parent', per: 'person' },
  consent: { label: 'Phiếu đồng ý tham gia hoạt động', note: 'Tham quan, ngoại khóa; phụ huynh ký gửi lại', group: 'parent', per: 'person' },
  praise: { label: 'Thư khen gửi gia đình', note: 'Báo tin vui về tiến bộ của em', group: 'parent', per: 'person' },
  breach: { label: 'Thông báo vi phạm nội quy', note: 'Báo gia đình cùng nhắc nhở', group: 'parent', per: 'person' },
  absent: { label: 'Thông báo học sinh nghỉ học', note: 'Báo gia đình khi em vắng chưa rõ lý do', group: 'parent', per: 'person' },
  profile: { label: 'Phiếu thông tin học sinh', note: 'Phát đầu năm để gia đình điền, gửi lại', group: 'parent', per: 'person' },
  psign: { label: 'Bảng phụ huynh ký dự họp', note: 'Mỗi lớp một danh sách', group: 'parent', per: 'class' },
  pminutes: { label: 'Biên bản họp phụ huynh', note: 'Mỗi lớp một biên bản', group: 'parent', per: 'class' },

  // ───────── Học sinh ─────────
  leave: { label: 'Đơn xin nghỉ học', note: 'Phụ huynh viết và ký', group: 'student', per: 'person' },
  gate: { label: 'Giấy ra cổng', note: 'Phiếu nhỏ, in 3 giấy một tờ được', group: 'student', per: 'person' },
  late: { label: 'Giấy vào lớp', note: 'Cho em đi trễ hoặc từ phòng y tế về lớp', group: 'student', per: 'person' },
  review: { label: 'Bản kiểm điểm', note: 'Học sinh tự viết, phụ huynh ký', group: 'student', per: 'person' },
  pledge: { label: 'Bản cam kết', note: 'Học sinh và gia đình cùng ký', group: 'student', per: 'person' },
  health: { label: 'Phiếu theo dõi tại phòng y tế', note: 'Ghi tình trạng và cách xử lý', group: 'student', per: 'person' },
  label: { label: 'Nhãn vở', note: 'Mười nhãn một tờ, cắt rời', group: 'student', per: 'class' },
  tent: { label: 'Thẻ tên để bàn', note: 'Tên chữ lớn, cắt rời', group: 'student', per: 'class' },

  // ───────── Sổ sách của lớp ─────────
  week: { label: 'Bảng điểm danh theo tuần', note: 'Từ thứ Hai đến thứ Bảy', group: 'class', per: 'class' },
  month: { label: 'Bảng điểm danh theo tháng', note: 'Đủ 31 ngày trên một trang', group: 'class', per: 'class' },
  scores: { label: 'Bảng ghi điểm môn học', note: 'Thường xuyên, giữa kỳ, cuối kỳ', group: 'class', per: 'class' },
  homework: { label: 'Bảng theo dõi bài tập', note: 'Mười cột trống để ghi từng lần', group: 'class', per: 'class' },
  conduct: { label: 'Bảng theo dõi nề nếp tuần', note: 'Cho tổ trưởng hoặc cờ đỏ', group: 'class', per: 'class' },
  collect: { label: 'Danh sách thu nộp', note: 'Thu hồ sơ, bài làm, các khoản', group: 'class', per: 'class' },
  trip: { label: 'Danh sách tham gia hoạt động', note: 'Điểm danh lúc đi và lúc về', group: 'class', per: 'class' },
  contact: { label: 'Danh sách liên lạc phụ huynh', note: 'Cột điện thoại để trống, ghi tay', group: 'class', per: 'class' },
  award: { label: 'Danh sách khen thưởng', note: 'Chỉ chọn các em được khen', group: 'class', per: 'class' },
  duty: { label: 'Bảng phân công trực nhật', note: 'Theo tổ và ngày trong tuần', group: 'class', per: 'class' },
  rules: { label: 'Nội quy lớp học', note: 'Dán ở lớp, sửa theo lớp mình', group: 'class', per: 'class' },

  // ───────── Biên bản và chuyên môn ─────────
  cminutes: { label: 'Biên bản sinh hoạt lớp', note: 'Sơ kết tuần, kế hoạch tuần sau', group: 'minutes', per: 'class' },
  incident: { label: 'Biên bản sự việc', note: 'Ghi lại sự việc liên quan học sinh', group: 'minutes', per: 'once' },
  tminutes: { label: 'Biên bản họp tổ chuyên môn', note: 'Có phần thảo luận và kết luận', group: 'minutes', per: 'once' },
  observe: { label: 'Phiếu dự giờ', note: 'Ghi diễn biến tiết dạy và nhận xét', group: 'minutes', per: 'once' },
  swap: { label: 'Phiếu đổi tiết, dạy thay', note: 'Hai giáo viên và nhà trường ký', group: 'minutes', per: 'once' },
  tleave: { label: 'Đơn xin nghỉ của giáo viên', note: 'Có phần bàn giao tiết dạy', group: 'minutes', per: 'once' },
  borrow: { label: 'Phiếu mượn thiết bị, phòng học', note: 'Ghi lúc mượn và lúc trả', group: 'minutes', per: 'once' },
  handover: { label: 'Biên bản bàn giao', note: 'Tài sản, hồ sơ, thiết bị', group: 'minutes', per: 'once' },

  // ───────── Thi ─────────
  xopen: { label: 'Biên bản mở túi đề', note: 'Mỗi phòng thi một bản', group: 'exam', per: 'once' },
  xbreach: { label: 'Biên bản vi phạm quy chế thi', note: 'Giám thị lập tại phòng thi', group: 'exam', per: 'once' },
  xhand: { label: 'Biên bản giao nhận bài thi', note: 'Số bài, số tờ của từng phòng', group: 'exam', per: 'once' },
  regrade: { label: 'Đơn xin phúc khảo', note: 'Học sinh xin chấm lại bài', group: 'exam', per: 'person' },
} as const satisfies Record<string, Omit<DocDef, 'file'>>;

export type FormKey = keyof typeof FORM_DEFS;
export const FORMS = Object.fromEntries(Object.entries(FORM_DEFS).map(([k, d]) => [k, { ...d, file: d.label }])) as unknown as Record<FormKey, DocDef>;

const listDoc = (name: string, sub: string, foot = '<p class="p-first">Danh sách có {{s:count}} học sinh.</p>') => `${LIST_HEAD}${title(`${name} LỚP <span class="p-up">{{s:class}}</span>`, sub)}{{b:table}}${foot}`;

export const FORM_TEMPLATES: Record<FormKey, string> = {
  report: `${HEAD}${title('PHIẾU LIÊN LẠC', 'Kết quả học tập {{v:term}}, năm học {{v:year}}')}${TO_PARENT}${grid(
    ['Môn học', 'Điểm', 'Nhận xét của giáo viên'],
    ['Ngữ văn', 'Toán', 'Tiếng Anh', 'Khoa học tự nhiên', 'Lịch sử và Địa lí', 'Giáo dục công dân', 'Tin học', 'Công nghệ', 'Giáo dục thể chất', 'Nghệ thuật'].map((m) => [m]),
    'p-subjects',
  )}<p class="p-first">Kết quả học tập: ${DOTS} Kết quả rèn luyện: ${DOTS}</p><p>Số buổi nghỉ có phép: ……… Không phép: ………</p>${ask('Nhận xét của giáo viên chủ nhiệm:', 1)}${ask('Ý kiến của phụ huynh:', 1)}<div class="p-two"><div><p><b>PHỤ HUYNH</b></p><p><i>(Ký, ghi rõ họ tên)</i></p><p class="p-gap"></p></div><div><p class="p-up"><b>{{v:signer}}</b></p><p><i>(Ký, ghi rõ họ tên)</i></p><p class="p-gap"><b>{{v:signerName}}</b></p></div></div>`,
  notice: `${HEAD}${title('THÔNG BÁO', 'Về việc {{v:about}}')}${TO_PARENT}<p>{{v:school}} xin thông báo đến Quý phụ huynh về việc {{v:about}} như sau:</p><p><b>Thời gian:</b> {{v:when}}.</p><p><b>Nội dung:</b> {{v:content}}</p><p>Kính mong Quý phụ huynh nắm thông tin và phối hợp cùng nhà trường. Mọi thắc mắc xin liên hệ số điện thoại {{v:phone}}.</p><p>Trân trọng cảm ơn.</p>${SIGN}`,
  consent: `${HEAD}${title('PHIẾU ĐĂNG KÝ THAM GIA HOẠT ĐỘNG')}${TO_PARENT}<p>{{v:school}} tổ chức cho học sinh tham gia: <b>{{v:activity}}</b>.</p><p><b>Thời gian:</b> {{v:when}}.</p><p><b>Địa điểm:</b> {{v:where}}.</p><p><b>Chi phí:</b> {{v:cost}}.</p><p><b>Các em cần mang theo:</b> {{v:bring}}.</p><p>Quý phụ huynh vui lòng gửi lại phiếu dưới đây trước {{v:deadline}}. Số điện thoại liên hệ: {{v:phone}}.</p>${SIGN}${REPLY(`<p>${box} Đồng ý cho con tham gia {{v:activity}}&nbsp;&nbsp;&nbsp;&nbsp;${box} Không đồng ý</p>${ask('Lưu ý về sức khỏe, dị ứng, thuốc đang dùng:')}${ask('Số điện thoại khi cần liên lạc gấp:')}`)}`,
  praise: `${HEAD}${title('THƯ KHEN')}${TO_PARENT}<p>{{v:school}} vui mừng thông báo đến gia đình: trong {{v:term}}, năm học {{v:year}}, em <b>{{s:name}}</b> đã {{v:merit}}.</p><p>Kết quả này có được nhờ sự cố gắng của em và sự quan tâm của gia đình. Nhà trường khen ngợi em và mong em tiếp tục phát huy.</p><p>Trân trọng cảm ơn Quý phụ huynh đã đồng hành cùng nhà trường.</p>${SIGN}`,
  breach: `${HEAD}${title('THÔNG BÁO', 'Về việc học sinh vi phạm nội quy')}${TO_PARENT}<p>{{v:school}} xin thông báo: {{v:when}}, em <b>{{s:name}}</b> đã vi phạm nội quy của trường.</p>${ask('Nội dung vi phạm:', 2)}${ask('Nhà trường đã xử lý:', 1)}<p>Kính mong gia đình trao đổi, nhắc nhở để em sửa chữa và tiến bộ. Khi cần trao đổi thêm, xin liên hệ số điện thoại {{v:phone}}.</p>${ask('Ý kiến của gia đình:', 1)}<div class="p-two"><div><p><b>PHỤ HUYNH</b></p><p><i>(Ký, ghi rõ họ tên)</i></p><p class="p-gap"></p></div><div><p class="p-up"><b>{{v:signer}}</b></p><p><i>(Ký, ghi rõ họ tên)</i></p><p class="p-gap"><b>{{v:signerName}}</b></p></div></div>`,
  absent: `${HEAD}${title('THÔNG BÁO', 'Về việc học sinh nghỉ học')}${TO_PARENT}<p>{{v:school}} xin thông báo: em <b>{{s:name}}</b> đã nghỉ học {{v:absent}} mà nhà trường chưa nhận được lý do từ gia đình.</p><p>Đề nghị Quý phụ huynh liên hệ giáo viên chủ nhiệm qua số điện thoại {{v:phone}} trước {{v:deadline}} để cho biết lý do và nhắc em đi học đầy đủ.</p><p>Trân trọng cảm ơn.</p>${SIGN}`,
  profile: `${HEAD}${title('PHIẾU THÔNG TIN HỌC SINH', 'Năm học {{v:year}}')}<p class="p-first"><b>1. Học sinh</b></p><p>Họ và tên: <b>{{s:name}}</b>. Lớp: {{s:class}}. Giới tính: {{s:gender}}.</p><p>Ngày sinh: {{s:dob}}. Mã học sinh: {{s:code}}.</p>${ask('Nơi ở hiện nay:')}${ask('Dân tộc, tôn giáo:')}${ask('Sức khỏe cần lưu ý (dị ứng, bệnh nền, thị lực):')}${ask('Năng khiếu, sở thích:')}<p class="p-first"><b>2. Gia đình</b></p>${grid(['Quan hệ', 'Họ và tên', 'Năm sinh', 'Nghề nghiệp', 'Điện thoại'], [['Cha'], ['Mẹ'], ['Người giám hộ']])}${ask('Em đang sống cùng:')}${ask('Hoàn cảnh gia đình cần lưu ý:')}<p class="p-first"><b>3. Liên lạc</b></p>${ask('Khi cần gấp, gọi cho (họ tên, số điện thoại):')}${ask('Người được đón em (nếu có):')}${ask('Gia đình mong muốn ở nhà trường:')}${signs('HỌC SINH', 'PHỤ HUYNH')}`,
  psign: listDoc('DANH SÁCH PHỤ HUYNH DỰ HỌP', '{{v:when}}', '<p class="p-first">Tổng số: {{s:count}}. Có mặt: ……… Vắng: ………</p>'),
  pminutes: `${HEAD}${title('BIÊN BẢN HỌP PHỤ HUYNH', 'Lớp {{s:class}}, {{v:round}}, năm học {{v:year}}')}<p class="p-first"><b>Thời gian:</b> {{v:when}}. <b>Địa điểm:</b> {{v:where}}.</p>${ask('Chủ trì:')}${ask('Thư ký:')}<p>Sĩ số lớp: {{s:count}}. Phụ huynh có mặt: ……… Vắng: ………</p><p class="p-first"><b>1. Giáo viên chủ nhiệm báo cáo tình hình lớp</b></p>${ask('', 4)}<p class="p-first"><b>2. Ý kiến của phụ huynh</b></p>${ask('', 4)}<p class="p-first"><b>3. Giáo viên giải đáp</b></p>${ask('', 2)}<p class="p-first"><b>4. Nội dung thống nhất</b></p>${ask('', 3)}<p>Cuộc họp kết thúc lúc …… giờ …… cùng ngày. Biên bản đã được đọc lại và mọi người nhất trí.</p>${signs('THƯ KÝ', 'ĐẠI DIỆN PHỤ HUYNH', 'CHỦ TRÌ')}`,

  leave: `${MOTTO}${title('ĐƠN XIN NGHỈ HỌC')}<p class="p-first">Kính gửi: Ban giám hiệu {{v:school}} và giáo viên chủ nhiệm lớp {{s:class}}.</p>${ask('Tôi tên là:')}<p>Là phụ huynh em <b>{{s:name}}</b>, học sinh lớp <b>{{s:class}}</b>.</p><p>Tôi viết đơn này xin phép cho em được nghỉ học …… ngày, từ ngày …………… đến hết ngày …………….</p>${ask('Lý do:', 1)}<p>Gia đình sẽ nhắc em chép bài và làm bài đầy đủ. Xin trân trọng cảm ơn.</p>${DATE}${signs('GIÁO VIÊN CHỦ NHIỆM', 'PHỤ HUYNH')}`,
  gate: `${LIST_HEAD}${title('GIẤY RA CỔNG')}<p>Cho phép em: <b>{{s:name}}</b>, lớp <b>{{s:class}}</b></p><p>Được ra khỏi trường lúc …… giờ ……, ngày …… / …… / ………</p>${ask('Lý do:')}${ask('Người đón (họ tên, số điện thoại):')}${signs('NGƯỜI ĐÓN', 'NGƯỜI CHO PHÉP')}`,
  late: `${LIST_HEAD}${title('GIẤY VÀO LỚP')}<p>Cho phép em: <b>{{s:name}}</b>, lớp <b>{{s:class}}</b></p><p>Được vào lớp lúc …… giờ ……, tiết ……, ngày …… / …… / ………</p><p>Lý do: ${box} Đi trễ&nbsp;&nbsp;&nbsp;${box} Ở phòng y tế&nbsp;&nbsp;&nbsp;${box} Lý do khác</p>${ask('Ghi rõ:')}${signs('HỌC SINH', 'NGƯỜI CHO PHÉP')}`,
  review: `${MOTTO}${title('BẢN KIỂM ĐIỂM')}<p class="p-first">Kính gửi: Ban giám hiệu {{v:school}} và giáo viên chủ nhiệm lớp {{s:class}}.</p>${PUPIL}${ask('Em tự nhận thấy mình đã mắc lỗi (thời gian, nơi xảy ra, sự việc):', 4)}${ask('Vì sao em làm như vậy:', 2)}${ask('Việc đó ảnh hưởng đến ai, như thế nào:', 1)}${ask('Em sẽ sửa chữa bằng cách:', 2)}<p>Em xin hứa không tái phạm và mong thầy cô giúp đỡ em tiến bộ.</p>${DATE}${signs('PHỤ HUYNH', 'HỌC SINH')}`,
  pledge: `${MOTTO}${title('BẢN CAM KẾT', 'Về việc {{v:about}}')}<p class="p-first">Kính gửi: {{v:school}}.</p>${PUPIL}<p>Em xin cam kết thực hiện các điều sau trong năm học {{v:year}}:</p><p class="p-in">1. Đi học đúng giờ, nghỉ học phải có đơn xin phép của gia đình.</p><p class="p-in">2. Tôn trọng thầy cô, đoàn kết với bạn bè, không gây gổ, đánh nhau.</p><p class="p-in">3. Chấp hành luật giao thông, đội mũ bảo hiểm khi ngồi xe máy, xe đạp điện.</p><p class="p-in">4. Không mang đến trường vật nguy hiểm, chất cấm, thuốc lá, thuốc lá điện tử.</p><p class="p-in">5. Chỉ dùng điện thoại trong giờ học khi giáo viên cho phép.</p><p>Nếu vi phạm, em xin chịu trách nhiệm theo nội quy của trường. Gia đình cam kết cùng nhà trường nhắc nhở em thực hiện.</p>${DATE}${signs('GIÁO VIÊN CHỦ NHIỆM', 'PHỤ HUYNH', 'HỌC SINH')}`,
  health: `${LIST_HEAD}${title('PHIẾU THEO DÕI TẠI PHÒNG Y TẾ')}<p>Họ và tên: <b>{{s:name}}</b>. Lớp: <b>{{s:class}}</b>. Ngày sinh: {{s:dob}}.</p><p>Đến lúc …… giờ ……, ngày …… / …… / ……… Nhiệt độ: ………</p>${ask('Tình trạng:', 1)}${ask('Đã xử lý:', 1)}<p>Kết quả: ${box} Về lớp&nbsp;&nbsp;&nbsp;${box} Gia đình đón&nbsp;&nbsp;&nbsp;${box} Chuyển cơ sở y tế</p><p>Báo gia đình lúc …… giờ ……. Người nghe máy: ${DOTS}</p>${signs('NGƯỜI ĐƯA ĐẾN', 'NHÂN VIÊN Y TẾ')}`,
  label: `{{b:table}}`,
  tent: `{{b:table}}`,

  week: listDoc('BẢNG ĐIỂM DANH', 'Tuần {{v:week}}', '<p class="p-first">Sĩ số: {{s:count}}. Ghi P: nghỉ có phép, K: nghỉ không phép, T: đi trễ.</p>'),
  month: listDoc('BẢNG ĐIỂM DANH', 'Tháng {{v:month}}', '<p class="p-first">Sĩ số: {{s:count}}. Ghi P: nghỉ có phép, K: nghỉ không phép, T: đi trễ.</p>'),
  scores: listDoc('BẢNG GHI ĐIỂM', 'Môn {{v:lesson}}, {{v:term}}, năm học {{v:year}}', '<p class="p-first">Sĩ số: {{s:count}}. TX: thường xuyên, GK: giữa kỳ, CK: cuối kỳ, TB: trung bình môn.</p><div class="p-sign"><p><b>GIÁO VIÊN BỘ MÔN</b></p><p><i>(Ký, ghi rõ họ tên)</i></p><p class="p-gap"></p></div>'),
  homework: listDoc('BẢNG THEO DÕI BÀI TẬP', 'Môn {{v:lesson}}, {{v:term}}', '<p class="p-first">Sĩ số: {{s:count}}. Ghi Đ: đủ, T: thiếu, K: không làm.</p>'),
  conduct: listDoc('BẢNG THEO DÕI NỀ NẾP', 'Tuần {{v:week}}', '<p class="p-first">Sĩ số: {{s:count}}.</p>' + signs('NGƯỜI THEO DÕI', 'GIÁO VIÊN CHỦ NHIỆM')),
  collect: listDoc('DANH SÁCH THU NỘP', '{{v:collect}}', '<p class="p-first">Tổng số: {{s:count}}. Đã nộp: ……… Chưa nộp: ………</p>' + signs('NGƯỜI THU', 'NGƯỜI NHẬN')),
  trip: listDoc('DANH SÁCH THAM GIA', '{{v:activity}}', '<p class="p-first">Tổng số: {{s:count}}. Lúc đi: ……… Lúc về: ………</p>' + signs('NGƯỜI PHỤ TRÁCH')),
  contact: listDoc('DANH SÁCH LIÊN LẠC PHỤ HUYNH', 'Năm học {{v:year}}'),
  award: listDoc('DANH SÁCH KHEN THƯỞNG', 'Năm học {{v:year}}, {{v:term}}', '<p class="p-first">Danh sách có {{s:count}} học sinh.</p><div class="p-two"><div><p><b>NGƯỜI LẬP</b></p><p><i>(Ký, ghi rõ họ tên)</i></p><p class="p-gap"></p></div><div><p class="p-up"><b>{{v:signer}}</b></p><p><i>(Ký, ghi rõ họ tên)</i></p><p class="p-gap"><b>{{v:signerName}}</b></p></div></div>'),
  duty: `${LIST_HEAD}${title('BẢNG PHÂN CÔNG TRỰC NHẬT LỚP <span class="p-up">{{s:class}}</span>', 'Tuần {{v:week}}')}${grid(['Công việc', 'Thứ Hai', 'Thứ Ba', 'Thứ Tư', 'Thứ Năm', 'Thứ Sáu', 'Thứ Bảy'], [['Quét lớp'], ['Lau bảng'], ['Kê bàn ghế'], ['Đổ rác'], ['Tưới cây'], ['Tắt điện, đóng cửa'], ['Tổ trưởng kiểm tra']], 'p-tall')}<p class="p-first"><b>Lưu ý:</b> Tổ trực nhật đến trước giờ vào lớp 15 phút. Bạn nào nghỉ thì nhờ bạn cùng tổ làm thay.</p>${signs('LỚP TRƯỞNG', 'GIÁO VIÊN CHỦ NHIỆM')}`,
  rules: `${LIST_HEAD}${title('NỘI QUY LỚP <span class="p-up">{{s:class}}</span>', 'Năm học {{v:year}}')}<p class="p-first">1. Đi học đều, đúng giờ. Nghỉ học phải có đơn xin phép của phụ huynh.</p><p>2. Mặc đồng phục đúng quy định, đầu tóc gọn gàng.</p><p>3. Học bài, làm bài đầy đủ trước khi đến lớp, mang đủ sách vở và đồ dùng.</p><p>4. Trong giờ học chú ý nghe giảng, hăng hái phát biểu, không làm việc riêng.</p><p>5. Trung thực khi làm bài kiểm tra.</p><p>6. Lễ phép với thầy cô, tôn trọng và giúp đỡ bạn bè, không nói tục, không đánh nhau.</p><p>7. Giữ lớp sạch đẹp, bỏ rác đúng chỗ, tắt điện và quạt khi ra về.</p><p>8. Giữ gìn bàn ghế, thiết bị. Làm hỏng phải báo ngay cho giáo viên.</p><p>9. Chỉ dùng điện thoại khi giáo viên cho phép.</p><p>10. Tham gia đầy đủ hoạt động của lớp và của trường.</p>${signs('LỚP TRƯỞNG', 'ĐẠI DIỆN PHỤ HUYNH', 'GIÁO VIÊN CHỦ NHIỆM')}`,

  cminutes: `${HEAD}${title('BIÊN BẢN SINH HOẠT LỚP', 'Lớp {{s:class}}, tuần {{v:week}}')}<p class="p-first"><b>Thời gian:</b> {{v:when}}. Sĩ số: {{s:count}}. Vắng: ………</p>${ask('Chủ trì:')}${ask('Thư ký:')}<p class="p-first"><b>1. Các tổ báo cáo tuần qua</b></p>${grid(['Tổ', 'Ưu điểm', 'Hạn chế', 'Xếp loại'], [['Tổ 1'], ['Tổ 2'], ['Tổ 3'], ['Tổ 4']])}<p class="p-first"><b>2. Tuyên dương, nhắc nhở</b></p>${ask('Tuyên dương:')}${ask('Nhắc nhở:')}<p class="p-first"><b>3. Kế hoạch tuần tới</b></p>${ask('', 2)}<p class="p-first"><b>4. Ý kiến của lớp và giáo viên chủ nhiệm</b></p>${ask('', 1)}${signs('THƯ KÝ', 'LỚP TRƯỞNG', 'GIÁO VIÊN CHỦ NHIỆM')}`,
  incident: `${HEAD}${title('BIÊN BẢN SỰ VIỆC')}<p class="p-first">Hôm nay, lúc …… giờ ……, ngày …… tháng …… năm ………, tại ${DOTS}, chúng tôi gồm:</p>${grid(['STT', 'Họ và tên', 'Chức vụ hoặc lớp', 'Vai trò'], [['1'], ['2'], ['3'], ['4']], 'p-write p-num')}${ask('Diễn biến sự việc:', 5)}${ask('Ý kiến của những người liên quan:', 2)}${ask('Người chứng kiến:')}${ask('Biện pháp đã xử lý:', 2)}<p>Biên bản lập xong lúc …… giờ ……, đã đọc lại cho mọi người cùng nghe và ký xác nhận.</p>${signs('NGƯỜI LIÊN QUAN', 'NGƯỜI CHỨNG KIẾN', 'NGƯỜI LẬP BIÊN BẢN')}`,
  tminutes: `${HEAD}${title('BIÊN BẢN HỌP TỔ CHUYÊN MÔN', 'Tổ {{v:team}}')}<p class="p-first"><b>Thời gian:</b> {{v:when}}. <b>Địa điểm:</b> {{v:where}}.</p>${ask('Chủ trì:')}${ask('Thư ký:')}<p>Có mặt: ……… Vắng: ……… (lý do: ${DOTS})</p><p class="p-first"><b>1. Đánh giá công việc thời gian qua</b></p>${ask('', 2)}<p class="p-first"><b>2. Kế hoạch thời gian tới</b></p>${ask('', 2)}<p class="p-first"><b>3. Thảo luận</b></p>${ask('', 1)}<p class="p-first"><b>4. Kết luận và phân công</b></p>${grid(['Công việc', 'Người phụ trách', 'Hạn xong'], empty(3))}<p class="p-first">Cuộc họp kết thúc lúc …… giờ …… cùng ngày.</p>${signs('THƯ KÝ', 'CHỦ TRÌ')}`,
  observe: `${LIST_HEAD}${title('PHIẾU DỰ GIỜ', 'Năm học {{v:year}}')}${ask('Người dạy:')}${ask('Người dự:')}<p>Môn: ${DOTS} Lớp: ……… Tiết: …… Ngày: …… / …… / ………</p>${ask('Tên bài dạy:')}<p class="p-first"><b>1. Diễn biến tiết dạy</b></p>${grid(['Thời gian', 'Hoạt động của giáo viên và học sinh', 'Nhận xét'], [['Khởi động'], ['Hình thành kiến thức'], ['Luyện tập'], ['Vận dụng']], 'p-lesson')}<p class="p-first"><b>2. Đánh giá</b></p>${grid(['Nội dung', 'Tốt', 'Khá', 'Đạt', 'Chưa đạt'], [['Kế hoạch bài dạy, mục tiêu, thiết bị, học liệu'], ['Cách tổ chức hoạt động cho học sinh'], ['Theo dõi, hỗ trợ và đánh giá học sinh'], ['Học sinh tích cực, hợp tác, hoàn thành nhiệm vụ']], 'p-check')}${ask('Ưu điểm:', 1)}${ask('Cần rút kinh nghiệm:', 1)}${ask('Xếp loại chung:')}${signs('NGƯỜI DẠY', 'NGƯỜI DỰ')}`,
  swap: `${HEAD}${title('PHIẾU ĐỔI TIẾT, DẠY THAY')}${ask('Giáo viên đề nghị:')}${ask('Giáo viên dạy thay hoặc đổi tiết:')}${ask('Lý do:')}${grid(['Ngày', 'Tiết', 'Lớp', 'Môn', 'Bài dạy', 'Dạy bù (ngày, tiết)'], empty(5))}<p class="p-first">Hai bên đã thống nhất và bàn giao nội dung bài dạy.</p>${signs('NGƯỜI ĐỀ NGHỊ', 'NGƯỜI DẠY THAY', 'BAN GIÁM HIỆU')}`,
  tleave: `${MOTTO}${title('ĐƠN XIN NGHỈ')}<p class="p-first">Kính gửi: Ban giám hiệu {{v:school}}.</p><p>Tôi là: <b>{{v:teacher}}</b>, tổ {{v:team}}.</p><p>Tôi làm đơn này xin phép được nghỉ …… ngày, từ ngày …………… đến hết ngày …………….</p>${ask('Lý do:', 1)}<p>Trong thời gian nghỉ, tôi đã bàn giao các tiết dạy như sau:</p>${grid(['Ngày', 'Tiết', 'Lớp', 'Môn', 'Giáo viên dạy thay', 'Ký nhận'], empty(4))}<p class="p-first">Kính mong Ban giám hiệu xem xét. Tôi xin trân trọng cảm ơn.</p>${DATE}${signs('BAN GIÁM HIỆU', 'TỔ TRƯỞNG', 'NGƯỜI LÀM ĐƠN')}`,
  borrow: `${LIST_HEAD}${title('PHIẾU MƯỢN THIẾT BỊ, PHÒNG HỌC')}${ask('Người mượn, lớp hoặc tổ:')}${ask('Dùng cho (tiết, bài, hoạt động):')}<p>Mượn lúc …… giờ ……, ngày …… / …… / ……… Hẹn trả: ${DOTS}</p>${grid(['Tên thiết bị hoặc phòng', 'Số lượng', 'Lúc mượn', 'Lúc trả'], empty(4))}<p class="p-first">Người mượn giữ gìn cẩn thận, hỏng hoặc mất phải báo ngay.</p>${signs('NGƯỜI MƯỢN', 'NGƯỜI CHO MƯỢN', 'NHẬN LẠI')}`,
  handover: `${HEAD}${title('BIÊN BẢN BÀN GIAO')}<p class="p-first">Hôm nay, ngày …… tháng …… năm ………, tại {{v:school}}, chúng tôi gồm:</p>${ask('Bên giao (họ tên, chức vụ):')}${ask('Bên nhận (họ tên, chức vụ):')}<p>Hai bên cùng kiểm tra và bàn giao các nội dung sau:</p>${grid(['STT', 'Nội dung bàn giao', 'Số lượng', 'Tình trạng', 'Ghi chú'], Array.from({ length: 8 }, (_, i) => [String(i + 1)]), 'p-write p-num')}${ask('Ý kiến khác:', 1)}<p>Biên bản lập thành hai bản, mỗi bên giữ một bản.</p>${signs('BÊN GIAO', 'BÊN NHẬN')}`,

  xopen: `${HEAD}${title('BIÊN BẢN MỞ TÚI ĐỀ', '{{v:examName}}, năm học {{v:year}}')}<p class="p-first">Môn: ${DOTS} Phòng thi số: ……… Ngày thi: …… / …… / ………</p><p>Hôm nay, lúc …… giờ ……, trước toàn thể thí sinh trong phòng, chúng tôi gồm:</p>${ask('Giám thị 1:')}${ask('Giám thị 2:')}${ask('Đại diện thí sinh 1 (họ tên, số báo danh):')}${ask('Đại diện thí sinh 2 (họ tên, số báo danh):')}<p>Đã cùng kiểm tra túi đề trước khi mở:</p><p class="p-in">Niêm phong: ${box} Còn nguyên&nbsp;&nbsp;&nbsp;&nbsp;${box} Không còn nguyên</p><p class="p-in">Số đề ghi ngoài túi: ……… Số đề thực tế: ………</p>${ask('Ghi chú:', 1)}${signs('THÍ SINH 1', 'THÍ SINH 2')}${signs('GIÁM THỊ 1', 'GIÁM THỊ 2')}`,
  xbreach: `${HEAD}${title('BIÊN BẢN VI PHẠM QUY CHẾ THI', '{{v:examName}}, năm học {{v:year}}')}<p class="p-first">Lúc …… giờ ……, ngày …… / …… / ………, tại phòng thi số ………, môn ${DOTS}</p>${ask('Giám thị 1:')}${ask('Giám thị 2:')}${ask('Thí sinh vi phạm (họ tên, lớp):')}${ask('Số báo danh:')}${ask('Nội dung vi phạm:', 3)}${ask('Tang vật (nếu có):')}<p>Đề nghị xử lý: ${box} Khiển trách&nbsp;&nbsp;&nbsp;${box} Cảnh cáo&nbsp;&nbsp;&nbsp;${box} Đình chỉ thi</p>${ask('Ý kiến của thí sinh:', 1)}${signs('THÍ SINH', 'GIÁM THỊ 1', 'GIÁM THỊ 2')}`,
  xhand: `${HEAD}${title('BIÊN BẢN GIAO NHẬN BÀI THI', '{{v:examName}}, năm học {{v:year}}')}<p class="p-first">Môn: ${DOTS} Khối: ……… Ngày thi: …… / …… / ………</p>${grid(['Phòng thi', 'Số thí sinh', 'Vắng', 'Số bài', 'Số tờ', 'Người giao ký', 'Người nhận ký'], empty(12))}<p class="p-first">Tổng số bài: ……… Tổng số tờ: ………</p>${signs('NGƯỜI GIAO', 'NGƯỜI NHẬN')}`,
  regrade: `${MOTTO}${title('ĐƠN XIN PHÚC KHẢO BÀI KIỂM TRA')}<p class="p-first">Kính gửi: Ban giám hiệu {{v:school}}.</p>${PUPIL}<p>Em đã dự {{v:examName}}, năm học {{v:year}}. Số báo danh: ……… Phòng: ………</p><p>Em xin được phúc khảo các bài sau:</p>${grid(['Môn', 'Điểm cũ', 'Lý do xin chấm lại (ghi rõ câu, phần)'], empty(3))}<p class="p-first">Kính mong Ban giám hiệu xem xét. Em xin chân thành cảm ơn.</p>${DATE}${signs('PHỤ HUYNH', 'HỌC SINH')}`,
};

/** Bảng danh sách của từng mẫu: cột lấy từ hồ sơ rồi tới các cột trống */
export type Info = 'dob' | 'gender' | 'code' | 'address' | 'guardian';
export const INFO_LABEL: Record<Info, string> = { dob: 'Ngày sinh', gender: 'Giới tính', code: 'Mã học sinh', address: 'Địa chỉ', guardian: 'Phụ huynh' };
export const FORM_TABLES: Partial<Record<FormKey, { info: Info[]; blanks: string[]; cls?: string }>> = {
  psign: { info: ['guardian'], blanks: ['Người dự họp', 'Điện thoại', 'Ký tên'] },
  week: { info: [], blanks: ['Hai', 'Ba', 'Tư', 'Năm', 'Sáu', 'Bảy', 'Có phép', 'Không phép'] },
  month: { info: [], blanks: Array.from({ length: 31 }, (_, i) => String(i + 1)), cls: 'p-month' },
  scores: { info: ['dob'], blanks: ['TX1', 'TX2', 'TX3', 'TX4', 'GK', 'CK', 'TB'] },
  homework: { info: [], blanks: Array.from({ length: 10 }, (_, i) => String(i + 1)) },
  conduct: { info: [], blanks: ['Đi trễ', 'Đồng phục', 'Bài tập', 'Mất trật tự', 'Phát biểu', 'Tổng điểm', 'Xếp loại'] },
  collect: { info: [], blanks: ['Ngày nộp', 'Nội dung', 'Ký nộp', 'Ghi chú'] },
  trip: { info: ['dob', 'guardian'], blanks: ['Phiếu đồng ý', 'Lúc đi', 'Lúc về'] },
  contact: { info: ['dob', 'guardian', 'address'], blanks: ['Điện thoại'] },
  award: { info: ['dob'], blanks: ['Thành tích', 'Phần thưởng', 'Ký nhận'] },
};

/** Khối CSS riêng của các mẫu phiếu */
export const FORM_CSS = `
.paper p.p-tight { margin-top: 0; }
.paper p.p-fill { border-bottom: 1px dotted #000; min-height: 1.55em; }
.paper .p-write, .paper .p-lesson, .paper .p-check { break-inside: avoid; }
.paper .p-write td { height: 2em; }
.paper .p-num td:first-child { width: 2.6em; text-align: center; }
.paper .p-subjects td { height: 1.7em; }
.paper .p-subjects td:first-child { width: 32%; }
.paper .p-subjects td:nth-child(2) { width: 14%; text-align: center; }
.paper .p-tall { table-layout: fixed; }
.paper .p-tall td { height: 3.2em; }
.paper .p-lesson td { height: 3.3em; vertical-align: top; }
.paper .p-lesson td:first-child { width: 20%; }
.paper .p-lesson td:last-child { width: 28%; }
.paper .p-check td:first-child { width: 56%; }
.paper .p-table .p-month { font-size: 0.6em; }
.paper .p-table .p-month th, .paper .p-table .p-month td { padding: 0.35em 0.1em; }
.paper .p-table .p-month th { min-width: 1.35em; }
.paper .p-table .p-month td:nth-child(2) { white-space: nowrap; padding: 0.35em 0.4em; }
.paper .p-table .p-labels { table-layout: fixed; }
.paper .p-table .p-labels td { height: 50mm; border: 1px dashed #000; padding: 0 1.2em; }
.paper .p-table .p-labels p { margin-top: 0.15em; }
.paper .p-table .p-tents td { height: 60mm; text-align: center; }
.paper .p-tents b { display: block; font-size: 1.9em; line-height: 1.25; }
`;
