import { BadRequestException, Body, ConflictException, Controller, Delete, Get, Injectable, NotFoundException, Param, ParseUUIDPipe, Patch, Post, Put, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { type OfficeDocument, Prisma } from '@prisma/client';
import { Type } from 'class-transformer';
import { IsIn, IsInt, IsOptional, IsString, Matches, Max, MaxLength, Min, MinLength, ValidateIf } from 'class-validator';
import * as ExcelJS from 'exceljs';
import { AuditService } from '../audit/audit.service';
import { CurrentUser, ReqMeta, Roles } from '../common/decorators';
import type { AuthUser, RequestMeta } from '../common/types/auth-user';
import { PrismaService } from '../prisma/prisma.service';
import { Clean, dmy, schoolOf, todayVN, toDay, xlsx, YMD, ymdOf } from './office-common';
import { sheet } from './office-records';

export const BOOKS = { IN: 'Sổ văn bản đến', OUT: 'Sổ văn bản đi', PAPER: 'Sổ cấp giấy' } as const;
type Book = keyof typeof BOOKS;
const KINDS = Object.keys(BOOKS);

export class DocQueryDto {
  @IsIn(KINDS)
  kind: Book;

  @Type(() => Number)
  @IsInt()
  @Min(2000)
  @Max(2100)
  year: number;
}

export class DocDto {
  @IsIn(KINDS, { message: 'Chọn sổ' })
  kind: Book;

  @Matches(YMD, { message: 'Ngày ghi sổ không hợp lệ' })
  date: string;

  /** Bỏ trống = lấy số kế tiếp */
  @IsOptional()
  @IsInt({ message: 'Số thứ tự phải là số nguyên' })
  @Min(1)
  @Max(99999)
  number?: number;

  /** Chèn số: 12a, 12b… */
  @IsOptional()
  @Matches(/^[a-zđ]{0,2}$/, { message: 'Phần chữ sau số chỉ gồm 1 đến 2 chữ thường, ví dụ a' })
  suffix?: string;

  @IsOptional()
  @Clean()
  @IsString()
  @MaxLength(80)
  code?: string;

  @IsOptional()
  @ValidateIf((o: DocDto) => !!o.signedOn)
  @Matches(YMD, { message: 'Ngày văn bản không hợp lệ' })
  signedOn?: string | null;

  @IsOptional()
  @Clean()
  @IsString()
  @MaxLength(200)
  party?: string;

  @Clean()
  @IsString()
  @MinLength(2, { message: 'Nhập trích yếu nội dung' })
  @MaxLength(500)
  title: string;

  @IsOptional()
  @Clean()
  @IsString()
  @MaxLength(120)
  handler?: string;

  @IsOptional()
  @ValidateIf((o: DocDto) => !!o.dueDate)
  @Matches(YMD, { message: 'Hạn xử lý không hợp lệ' })
  dueDate?: string | null;

  @IsOptional()
  @Clean()
  @IsString()
  @MaxLength(500)
  note?: string;
}

export class DocStateDto {
  @IsIn(['done', 'open', 'void', 'restore'])
  action: 'done' | 'open' | 'void' | 'restore';
}

const isDup = (e: unknown) => e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002';

@Injectable()
export class OfficeDocumentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly audit: AuditService,
  ) {}

  private view(d: OfficeDocument) {
    return {
      id: d.id,
      kind: d.kind,
      number: d.number,
      suffix: d.suffix,
      date: ymdOf(d.date),
      code: d.code,
      signedOn: d.signedOn && ymdOf(d.signedOn),
      party: d.party,
      title: d.title,
      handler: d.handler,
      dueDate: d.dueDate && ymdOf(d.dueDate),
      doneOn: d.doneOn && ymdOf(d.doneOn),
      voided: !!d.voidedAt,
      note: d.note,
    };
  }

  async list(user: AuthUser, q: DocQueryDto) {
    const schoolId = schoolOf(user);
    const [rows, due] = await Promise.all([
      this.prisma.officeDocument.findMany({ where: { schoolId, kind: q.kind, year: q.year }, orderBy: [{ number: 'desc' }, { suffix: 'desc' }], take: 5000 }),
      // Việc còn treo từ năm trước vẫn phải nhắc
      this.prisma.officeDocument.findMany({ where: { schoolId, kind: { in: ['IN', 'OUT'] }, dueDate: { not: null }, doneOn: null, voidedAt: null }, orderBy: { dueDate: 'asc' }, take: 50 }),
    ]);
    return { today: todayVN(), next: (rows[0]?.number ?? 0) + 1, items: rows.map((r) => this.view(r)), due: due.map((r) => ({ ...this.view(r), year: r.year })) };
  }

  private fields(dto: DocDto) {
    const date = toDay(dto.date);
    if (dto.date > todayVN()) throw new BadRequestException('Ngày ghi sổ không được sau hôm nay');
    if (dto.signedOn && dto.kind === 'IN' && dto.signedOn > dto.date) throw new BadRequestException('Ngày trên văn bản không thể sau ngày nhận');
    if (dto.dueDate && dto.dueDate < dto.date) throw new BadRequestException('Hạn xử lý phải từ ngày ghi sổ trở đi');
    if (dto.suffix && !dto.number) throw new BadRequestException('Chèn số có chữ thì phải nhập cả phần số');
    return {
      date,
      code: dto.code ?? '',
      signedOn: dto.signedOn ? toDay(dto.signedOn) : null,
      party: dto.party ?? '',
      title: dto.title,
      handler: dto.handler ?? '',
      dueDate: dto.dueDate ? toDay(dto.dueDate) : null,
      note: dto.note ?? '',
    };
  }

  async create(user: AuthUser, dto: DocDto, meta: RequestMeta) {
    const schoolId = schoolOf(user);
    const data = this.fields(dto);
    const year = data.date.getUTCFullYear();
    // Hai người cùng ghi một lúc thì lấy số kế tiếp lần nữa
    for (let i = 0; ; i++) {
      const number = dto.number ?? ((await this.prisma.officeDocument.aggregate({ where: { schoolId, kind: dto.kind, year }, _max: { number: true } }))._max.number ?? 0) + 1;
      try {
        const d = await this.prisma.officeDocument.create({ data: { schoolId, kind: dto.kind, year, number, suffix: dto.suffix ?? '', ...data } });
        await this.audit.log({ actorId: user.id, action: 'office.document_create', entityType: 'office_document', entityId: d.id, metadata: { kind: dto.kind, year, number }, ip: meta.ip });
        return { ...this.view(d), year };
      } catch (e) {
        if (!isDup(e)) throw e;
        if (dto.number || i >= 4) throw new ConflictException(`Số ${number}${dto.suffix ?? ''} đã có trong ${BOOKS[dto.kind].toLowerCase()} năm ${year}`);
      }
    }
  }

  private async find(user: AuthUser, id: string) {
    const d = await this.prisma.officeDocument.findFirst({ where: { id, schoolId: schoolOf(user) } });
    if (!d) throw new NotFoundException('Không tìm thấy dòng này trong sổ, có thể đã bị xóa');
    return d;
  }

  async update(user: AuthUser, id: string, dto: DocDto, meta: RequestMeta) {
    const old = await this.find(user, id);
    if (old.kind !== dto.kind) throw new BadRequestException('Không chuyển được sang sổ khác');
    const data = this.fields(dto);
    if (data.date.getUTCFullYear() !== old.year) throw new BadRequestException(`Số này thuộc sổ năm ${old.year}, ngày ghi sổ phải trong năm đó`);
    const number = dto.number ?? old.number;
    const suffix = dto.suffix ?? old.suffix;
    try {
      await this.prisma.officeDocument.update({ where: { id }, data: { ...data, number, suffix } });
    } catch (e) {
      if (isDup(e)) throw new ConflictException(`Số ${number}${suffix} đã có trong sổ năm ${old.year}`);
      throw e;
    }
    await this.audit.log({ actorId: user.id, action: 'office.document_update', entityType: 'office_document', entityId: id, metadata: { number }, ip: meta.ip });
    return { ok: true };
  }

  async state(user: AuthUser, id: string, action: DocStateDto['action'], meta: RequestMeta) {
    const old = await this.find(user, id);
    if (old.voidedAt && (action === 'done' || action === 'open')) throw new BadRequestException('Văn bản đã hủy');
    const data = { done: { doneOn: toDay(todayVN()) }, open: { doneOn: null }, void: { voidedAt: new Date() }, restore: { voidedAt: null } }[action];
    await this.prisma.officeDocument.update({ where: { id }, data });
    if (action === 'void' || action === 'restore') await this.audit.log({ actorId: user.id, action: `office.document_${action}`, entityType: 'office_document', entityId: id, ip: meta.ip });
    return { ok: true };
  }

  /** Chỉ xóa hẳn được số cuối sổ (vừa ghi nhầm); số ở giữa phải hủy để sổ không bị khuyết số. */
  async remove(user: AuthUser, id: string, meta: RequestMeta) {
    const d = await this.find(user, id);
    const last = await this.prisma.officeDocument.findFirst({ where: { schoolId: d.schoolId, kind: d.kind, year: d.year }, orderBy: [{ number: 'desc' }, { suffix: 'desc' }], select: { id: true } });
    if (last?.id !== id && !d.suffix) throw new BadRequestException('Chỉ xóa được số cuối cùng của sổ. Số ở giữa thì dùng Hủy số để sổ không bị khuyết.');
    await this.prisma.officeDocument.delete({ where: { id } });
    await this.audit.log({ actorId: user.id, action: 'office.document_delete', entityType: 'office_document', entityId: id, metadata: { kind: d.kind, year: d.year, number: d.number, title: d.title }, ip: meta.ip });
    return { ok: true };
  }

  async excel(user: AuthUser, q: DocQueryDto) {
    const { items } = await this.list(user, q);
    const wb = new ExcelJS.Workbook();
    const rows = [...items].reverse();
    const d = (s: string | null) => (s ? dmy(s) : '');
    const no = (x: (typeof rows)[number]) => (x.suffix ? `${x.number}${x.suffix}` : x.number);
    const note = (x: (typeof rows)[number]) => [x.voided ? 'ĐÃ HỦY' : '', x.note].filter(Boolean).join('. ');
    const title = `${BOOKS[q.kind]} năm ${q.year}`;
    if (q.kind === 'IN')
      sheet(wb, 'Văn bản đến', title, ['Số đến', 'Ngày đến', 'Nơi gửi', 'Số, ký hiệu', 'Ngày văn bản', 'Trích yếu nội dung', 'Người xử lý', 'Hạn xử lý', 'Ngày xong', 'Ghi chú'], [9, 13, 30, 20, 14, 50, 24, 13, 13, 30], rows.map((x) => [no(x), d(x.date), x.party, x.code, d(x.signedOn), x.title, x.handler, d(x.dueDate), d(x.doneOn), note(x)]));
    else if (q.kind === 'OUT')
      sheet(wb, 'Văn bản đi', title, ['Số', 'Số, ký hiệu', 'Ngày văn bản', 'Trích yếu nội dung', 'Nơi nhận', 'Người ký hoặc soạn', 'Ghi chú'], [9, 20, 14, 50, 34, 26, 30], rows.map((x) => [no(x), x.code, d(x.date), x.title, x.party, x.handler, note(x)]));
    else sheet(wb, 'Cấp giấy', title, ['Số', 'Ngày cấp', 'Loại giấy, lý do', 'Cấp cho', 'Người nhận', 'Ghi chú'], [9, 13, 46, 34, 26, 30], rows.map((x) => [no(x), d(x.date), x.title, x.party, x.handler, note(x)]));
    return Buffer.from(await wb.xlsx.writeBuffer());
  }
}

@ApiTags('Office')
@ApiBearerAuth()
@Roles('OFFICE')
@Controller('office/documents')
export class OfficeDocumentsController {
  constructor(private readonly docs: OfficeDocumentsService) {}

  @Get()
  list(@CurrentUser() user: AuthUser, @Query() q: DocQueryDto) {
    return this.docs.list(user, q);
  }

  @Get('export')
  async export(@CurrentUser() user: AuthUser, @Query() q: DocQueryDto) {
    return xlsx(await this.docs.excel(user, q), 'so-van-ban');
  }

  @Post()
  create(@CurrentUser() user: AuthUser, @Body() dto: DocDto, @ReqMeta() meta: RequestMeta) {
    return this.docs.create(user, dto, meta);
  }

  @Put(':id')
  update(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: DocDto, @ReqMeta() meta: RequestMeta) {
    return this.docs.update(user, id, dto, meta);
  }

  @Patch(':id/state')
  state(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: DocStateDto, @ReqMeta() meta: RequestMeta) {
    return this.docs.state(user, id, dto.action, meta);
  }

  @Delete(':id')
  remove(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @ReqMeta() meta: RequestMeta) {
    return this.docs.remove(user, id, meta);
  }
}
