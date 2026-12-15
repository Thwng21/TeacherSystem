import { ApiProperty, ApiPropertyOptional, PartialType, PickType } from '@nestjs/swagger';
import { CalendarEventType, TimetableStatus } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, ArrayNotEmpty, IsArray, IsBoolean, IsDateString, IsEnum, IsIn, IsInt, IsOptional, IsString, IsUUID, Matches, Max, MaxLength, Min, ValidateNested } from 'class-validator';
import { MAX_PERIODS, MAX_SESSIONS } from '@teacheros/shared';

const clean = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() || undefined : value);
const TIME = /^([01]\d|2[0-3]):[0-5]\d$/;
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const HEX = /^#[0-9a-fA-F]{6}$/;

export class RangeQueryDto {
  @ApiProperty({ example: '2026-12-07' })
  @Matches(DATE, { message: 'Ngày dạng YYYY-MM-DD' })
  from: string;

  @ApiProperty({ example: '2026-12-13' })
  @Matches(DATE, { message: 'Ngày dạng YYYY-MM-DD' })
  to: string;
}

export class CreateLessonDto {
  @ApiProperty()
  @IsUUID('all', { message: 'Chọn lớp' })
  classId: string;

  @ApiProperty({ example: '2026-12-14', description: 'Ngày dạy (với lịch lặp: ngày bắt đầu)' })
  @Matches(DATE, { message: 'Ngày dạng YYYY-MM-DD' })
  date: string;

  @ApiProperty({ minimum: 1, maximum: 10 })
  @Type(() => Number)
  @IsInt()
  @Min(1, { message: `Tiết từ 1 đến ${MAX_PERIODS}` })
  @Max(MAX_PERIODS, { message: `Tiết từ 1 đến ${MAX_PERIODS}` })
  period: number;

  @ApiProperty({ example: '07:00' })
  @Matches(TIME, { message: 'Giờ dạng HH:mm' })
  startTime: string;

  @ApiProperty({ example: '07:45' })
  @Matches(TIME, { message: 'Giờ dạng HH:mm' })
  endTime: string;

  @ApiPropertyOptional({ example: 'Tin học' })
  @IsOptional()
  @Transform(clean)
  @IsString()
  @MaxLength(60)
  subject?: string;

  @ApiPropertyOptional({ example: 'Phòng Tin 1' })
  @IsOptional()
  @Transform(clean)
  @IsString()
  @MaxLength(40)
  room?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(clean)
  @IsString()
  @MaxLength(500)
  note?: string;

  @ApiPropertyOptional({ description: 'Lặp lại hằng tuần cùng thứ, cùng tiết' })
  @IsOptional()
  @IsBoolean()
  repeatWeekly?: boolean;

  @ApiPropertyOptional({ description: 'Lặp đến hết ngày này (mặc định: hết học kỳ chứa ngày bắt đầu)' })
  @IsOptional()
  @Matches(DATE, { message: 'Ngày dạng YYYY-MM-DD' })
  repeatUntil?: string;

  @ApiPropertyOptional({ enum: ['SCHEDULED', 'MAKEUP'], description: 'MAKEUP = tiết dạy bù' })
  @IsOptional()
  @IsIn(['SCHEDULED', 'MAKEUP'])
  status?: 'SCHEDULED' | 'MAKEUP';
}

export class UpdateLessonDto {
  @ApiPropertyOptional({ enum: ['ONE', 'FOLLOWING'], description: 'ONE = chỉ tiết này; FOLLOWING = tiết này và các tiết sau cùng chuỗi lặp' })
  @IsOptional()
  @IsIn(['ONE', 'FOLLOWING'])
  scope?: 'ONE' | 'FOLLOWING';

  @ApiPropertyOptional({ description: 'Bài học trong phân phối chương trình (null = bỏ liên kết)' })
  @IsOptional()
  @Transform(({ value }) => (value === '' ? null : value))
  @IsUUID()
  curriculumLessonId?: string | null;

  @ApiPropertyOptional({ description: 'Giáo án dùng cho tiết này (null = bỏ liên kết)' })
  @IsOptional()
  @Transform(({ value }) => (value === '' ? null : value))
  @IsUUID()
  lessonPlanId?: string | null;

  @ApiPropertyOptional({ description: 'Chuyển tiết sang ngày khác (chỉ áp dụng scope=ONE)' })
  @IsOptional()
  @Matches(DATE, { message: 'Ngày dạng YYYY-MM-DD' })
  date?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_PERIODS)
  period?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Matches(TIME, { message: 'Giờ dạng HH:mm' })
  startTime?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Matches(TIME, { message: 'Giờ dạng HH:mm' })
  endTime?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  classId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(clean)
  @IsString()
  @MaxLength(60)
  subject?: string;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  room?: string | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  note?: string | null;

  @ApiPropertyOptional({ enum: TimetableStatus })
  @IsOptional()
  @IsEnum(TimetableStatus)
  status?: TimetableStatus;

  @ApiPropertyOptional({ example: '#1c7ed6', nullable: true, description: 'Màu ô tiết (null = màu theo lớp)' })
  @IsOptional()
  @Transform(({ value }) => (value === '' ? null : value))
  @Matches(HEX, { message: 'Màu dạng #RRGGBB' })
  color?: string | null;

  @ApiPropertyOptional({ example: '#d6336c', nullable: true, description: 'Màu chữ tên lớp (null = mặc định)' })
  @IsOptional()
  @Transform(({ value }) => (value === '' ? null : value))
  @Matches(HEX, { message: 'Màu dạng #RRGGBB' })
  labelColor?: string | null;
}

/** Sửa nhiều tiết cùng lúc: chỉ các trường được gửi mới bị thay đổi. */
export class BulkUpdateLessonsDto extends PickType(UpdateLessonDto, ['startTime', 'endTime', 'subject', 'room', 'note', 'status', 'color', 'labelColor'] as const) {
  @ApiProperty({ type: [String], description: 'Danh sách tiết (tối đa 300)' })
  @IsArray()
  @ArrayNotEmpty({ message: 'Chưa chọn tiết nào' })
  @ArrayMaxSize(300, { message: 'Tối đa 300 tiết mỗi lần' })
  @IsUUID('all', { each: true })
  ids: string[];
}

export class BulkDeleteLessonsDto {
  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayNotEmpty({ message: 'Chưa chọn tiết nào' })
  @ArrayMaxSize(300, { message: 'Tối đa 300 tiết mỗi lần' })
  @IsUUID('all', { each: true })
  ids: string[];
}

export class DeleteLessonQueryDto {
  @ApiPropertyOptional({ enum: ['ONE', 'FOLLOWING', 'SERIES'] })
  @IsOptional()
  @IsIn(['ONE', 'FOLLOWING', 'SERIES'])
  scope?: 'ONE' | 'FOLLOWING' | 'SERIES';
}

export class CreateEventDto {
  @ApiProperty({ enum: CalendarEventType })
  @IsEnum(CalendarEventType)
  type: CalendarEventType;

  @ApiProperty({ example: 'Họp tổ chuyên môn' })
  @Transform(clean)
  @IsString()
  @MaxLength(200)
  title: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(clean)
  @IsString()
  @MaxLength(1000)
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(clean)
  @IsString()
  @MaxLength(120)
  location?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  classId?: string;

  @ApiProperty({ example: '2026-12-15T14:00:00+07:00' })
  @IsDateString({}, { message: 'Thời gian bắt đầu không hợp lệ' })
  startAt: string;

  @ApiProperty({ example: '2026-12-15T16:00:00+07:00' })
  @IsDateString({}, { message: 'Thời gian kết thúc không hợp lệ' })
  endAt: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  allDay?: boolean;

  @ApiPropertyOptional({ example: '#7c3aed', description: 'Màu hiển thị trên thời khóa biểu' })
  @IsOptional()
  @Transform(({ value }) => (value === '' ? null : value))
  @Matches(/^#[0-9a-fA-F]{6}$/, { message: 'Màu dạng #RRGGBB' })
  color?: string | null;
}

export class UpdateEventDto extends PartialType(CreateEventDto) {}

export class MoveLessonDto {
  @ApiProperty({ example: '2026-12-16' })
  @Matches(DATE, { message: 'Ngày dạng YYYY-MM-DD' })
  date: string;

  @ApiProperty({ example: 3 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(MAX_PERIODS)
  period: number;

  @ApiPropertyOptional({ enum: ['ONE', 'FOLLOWING'] })
  @IsOptional()
  @IsIn(['ONE', 'FOLLOWING'])
  scope?: 'ONE' | 'FOLLOWING';

  @ApiPropertyOptional({ description: 'Ô đích có tiết khác thì đổi chỗ hai tiết' })
  @IsOptional()
  @IsBoolean()
  swap?: boolean;
}

const HHMM = /^([01]\d|2[0-3]):[0-5]\d$/;

export class BellSessionDto {
  @ApiProperty({ example: 'Buoi toi' })
  @IsString()
  @MaxLength(40)
  label: string;

  @ApiProperty({ example: 3 })
  @IsInt()
  @Min(0)
  @Max(MAX_PERIODS)
  count: number;
}

export class BellTimeDto {
  @ApiProperty({ example: '18:00' })
  @Matches(HHMM, { message: 'Gio dang HH:MM' })
  start: string;

  @ApiProperty({ example: '18:45' })
  @Matches(HHMM, { message: 'Gio dang HH:MM' })
  end: string;
}

/** Khung gio rieng cua giao vien; kiem tra chi tiet (thu tu gio, tong so tiet) o validateBellSchedule. */
export class BellScheduleDto {
  @ApiProperty({ example: 'custom' })
  @IsString()
  @MaxLength(30)
  preset: string;

  @ApiProperty({ example: 'Tiet' })
  @IsString()
  @MaxLength(10)
  unit: string;

  @ApiProperty({ type: [BellSessionDto] })
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(MAX_SESSIONS)
  @ValidateNested({ each: true })
  @Type(() => BellSessionDto)
  sessions: BellSessionDto[];

  @ApiProperty({ type: [BellTimeDto] })
  @IsArray()
  @ArrayMaxSize(MAX_PERIODS)
  @ValidateNested({ each: true })
  @Type(() => BellTimeDto)
  times: BellTimeDto[];
}
