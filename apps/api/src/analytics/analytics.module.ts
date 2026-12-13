import { Controller, Get, Module, Param, ParseUUIDPipe } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import * as ExcelJS from 'exceljs';
import { xlsxFile } from '../assignments/assignments.controller';
import { AssignmentsModule } from '../assignments/assignments.module';
import { CurrentUser, Roles } from '../common/decorators';
import type { AuthUser } from '../common/types/auth-user';
import { AnalyticsService } from './analytics.service';

const LEVEL_LABEL = { TOT: 'Tốt', KHA: 'Khá', DAT: 'Đạt', CHUA_DAT: 'Chưa đạt' } as const;

@ApiTags('Analytics')
@ApiBearerAuth()
@Roles('TEACHER', 'SYSTEM_ADMIN')
@Controller('analytics')
export class AnalyticsController {
  constructor(private readonly svc: AnalyticsService) {}

  @Get('overview')
  @ApiOperation({ summary: 'Tổng quan các lớp năm học hiện tại' })
  overview(@CurrentUser() user: AuthUser) {
    return this.svc.overview(user);
  }

  @Get('classes/:classId')
  classReport(@CurrentUser() user: AuthUser, @Param('classId', ParseUUIDPipe) classId: string) {
    return this.svc.classReport(user, classId);
  }

  @Get('classes/:classId/assessments/:assignmentId')
  @ApiOperation({ summary: 'Phân tích một bài kiểm tra: thống kê, xếp hạng, phân tích từng câu' })
  assessment(@CurrentUser() user: AuthUser, @Param('classId', ParseUUIDPipe) classId: string, @Param('assignmentId', ParseUUIDPipe) assignmentId: string) {
    return this.svc.assessmentReport(user, classId, assignmentId);
  }

  @Get('classes/:classId/students/:studentId')
  @ApiOperation({ summary: 'Hồ sơ học tập một học sinh trong lớp' })
  student(@CurrentUser() user: AuthUser, @Param('classId', ParseUUIDPipe) classId: string, @Param('studentId', ParseUUIDPipe) studentId: string) {
    return this.svc.studentReport(user, classId, studentId);
  }

  @Get('classes/:classId/export')
  async export(@CurrentUser() user: AuthUser, @Param('classId', ParseUUIDPipe) classId: string) {
    const r = await this.svc.classReport(user, classId);
    const wb = new ExcelJS.Workbook();
    wb.creator = 'TeacherOS';
    const headFill = (row: ExcelJS.Row) => {
      row.font = { bold: true };
      row.eachCell((c) => (c.fill = { type: 'pattern', pattern: 'solid', fgColor: { argb: 'FFEDE6D6' } }));
    };

    const wi = wb.addWorksheet('Nhận định');
    wi.addRow([`NHẬN ĐỊNH — LỚP ${r.class.name.toUpperCase()}`]).font = { bold: true, size: 14 };
    wi.addRow([]);
    const st = r.summary.stats;
    for (const [k, v] of [
      ['Sĩ số', r.studentCount],
      ['ĐTB lớp', st.mean ?? ''],
      ['Trung vị', st.median ?? ''],
      ['Độ lệch chuẩn', st.sd ?? ''],
      ['Cao nhất / thấp nhất', st.n ? `${st.max} / ${st.min}` : ''],
      ['% đạt từ 5', st.passRate ?? ''],
      ['% từ 8 trở lên', st.goodRate ?? ''],
      ['Chuyên cần (%)', r.summary.attendanceRate ?? ''],
      ['Nộp bài (%)', r.summary.submissionRate ?? ''],
    ] as [string, string | number][])
      wi.addRow([k, v]);
    wi.addRow([]);
    for (const i of r.insights) wi.addRow([`• ${i.text}`]);
    wi.getColumn(1).width = 26;
    wi.getColumn(2).width = 16;

    const wa = wb.addWorksheet('Từng bài');
    headFill(wa.addRow(['Bài', 'Loại', 'Hình thức', 'TB', 'Trung vị', 'ĐLC', 'Cao nhất', 'Thấp nhất', '% đạt ≥5', '% ≥8', 'Có điểm', 'Vắng KT', 'Chưa nộp', 'Chờ chấm', 'Nộp muộn', 'Phút làm TB']));
    for (const a of r.assessments)
      wa.addRow([a.title, a.kind, a.mode, a.stats.mean ?? '', a.stats.median ?? '', a.stats.sd ?? '', a.stats.max ?? '', a.stats.min ?? '', a.stats.passRate ?? '', a.stats.goodRate ?? '', a.graded, a.absent, a.missing, a.pending, a.late, a.avgMinutes ?? '']);
    wa.getColumn(1).width = 40;
    for (let i = 2; i <= 16; i++) wa.getColumn(i).width = 10;

    const wm = wb.addWorksheet('Bảng điểm (thang 10)');
    headFill(wm.addRow(['STT', 'Họ và tên', ...r.assessments.map((a) => a.title), 'ĐTB', 'Hạng']));
    r.students.forEach((s, i) => wm.addRow([s.studentNumber ?? i + 1, s.fullName, ...s.marks.map((m, j) => m ?? (s.markStatus[j] === 'ABSENT' ? 'Vắng' : s.markStatus[j] === 'MISSING' ? 'Chưa nộp' : '')), s.average ?? '', s.rank ?? '']));
    wm.getColumn(2).width = 28;

    const wd = wb.addWorksheet('Chuyên cần');
    const NAME = { P: 'C', L: 'M', E: 'P', U: 'K', O: '?' } as const;
    headFill(wd.addRow(['STT', 'Họ và tên', ...r.attendanceMatrix.sessions.map((s) => s.date.slice(8, 10) + '/' + s.date.slice(5, 7))]));
    r.attendanceMatrix.rows.forEach((row, i) => wd.addRow([r.students[i].studentNumber ?? i + 1, r.students[i].fullName, ...row.codes.map((c) => (c ? NAME[c] : ''))]));
    wd.addRow([]);
    wd.addRow(['', 'C = có mặt, M = đi muộn, P = vắng có phép, K = vắng không phép']);
    wd.getColumn(2).width = 28;

    const ws = wb.addWorksheet('Từng học sinh');
    ws.addRow([`PHÂN TÍCH KẾT QUẢ HỌC TẬP — LỚP ${r.class.name.toUpperCase()}`]).font = { bold: true, size: 14 };
    ws.addRow([
      `Sĩ số ${r.studentCount} · ĐTB lớp ${r.summary.classAverage ?? '—'} · Chuyên cần ${r.summary.attendanceRate ?? '—'}% · Nộp bài ${r.summary.submissionRate ?? '—'}% · Cần quan tâm ${r.summary.atRisk}`,
    ]);
    ws.addRow([]);
    headFill(ws.addRow(['STT', 'Mã HS', 'Họ và tên', 'ĐTB', 'Hạng', 'Mức', 'Số đầu điểm', 'Cao nhất', 'Thấp nhất', 'Xu hướng (điểm/bài)', 'Chuyên cần (%)', 'Vắng có phép', 'Vắng không phép', 'Đi muộn', 'Thiếu bài', 'Nộp muộn', 'Cần quan tâm']));
    r.students.forEach((s, i) =>
      ws.addRow([
        s.studentNumber ?? i + 1,
        s.studentCode,
        s.fullName,
        s.average ?? '',
        s.rank ?? '',
        s.level ? LEVEL_LABEL[s.level] : '',
        s.scores,
        s.best ?? '',
        s.worst ?? '',
        s.trend ?? '',
        s.attendanceRate ?? '',
        s.absentExcused,
        s.absentUnexcused,
        s.lateArrivals,
        s.missing,
        s.lateSubmissions,
        s.flags.join('; '),
      ]),
    );
    [6, 14, 28, 8, 7, 10, 10, 9, 9, 12, 12, 10, 12, 9, 9, 9, 36].forEach((w, i) => (ws.getColumn(i + 1).width = w));
    const buf = Buffer.from(await wb.xlsx.writeBuffer());
    return xlsxFile(buf, `Phan_tich_${r.class.name}.xlsx`);
  }
}

@Module({
  imports: [AssignmentsModule],
  controllers: [AnalyticsController],
  providers: [AnalyticsService],
  exports: [AnalyticsService],
})
export class AnalyticsModule {}
