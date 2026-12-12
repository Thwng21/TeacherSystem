import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { AttendanceStatus } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsEnum, IsOptional, IsString, IsUUID, Matches, MaxLength, ValidateNested } from 'class-validator';

const DATE = /^\d{4}-\d{2}-\d{2}$/;
const clean = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() || undefined : value);

export class DayQueryDto {
  @ApiProperty({ example: '2026-12-14' })
  @Matches(DATE, { message: 'Ngày dạng YYYY-MM-DD' })
  date: string;

  @ApiPropertyOptional({ description: 'Tiết dạy trong thời khóa biểu (nếu điểm danh theo tiết)' })
  @IsOptional()
  @IsUUID()
  timetableEntryId?: string;
}

export class RangeDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Matches(DATE, { message: 'Ngày dạng YYYY-MM-DD' })
  from?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Matches(DATE, { message: 'Ngày dạng YYYY-MM-DD' })
  to?: string;
}

export class RecordInputDto {
  @ApiProperty()
  @IsUUID()
  studentId: string;

  @ApiProperty({ enum: AttendanceStatus })
  @IsEnum(AttendanceStatus, { message: 'Trạng thái điểm danh không hợp lệ' })
  status: AttendanceStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(clean)
  @IsString()
  @MaxLength(255)
  note?: string;
}

export class SaveAttendanceDto {
  @ApiProperty({ example: '2026-12-14' })
  @Matches(DATE, { message: 'Ngày dạng YYYY-MM-DD' })
  date: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  timetableEntryId?: string;

  @ApiProperty({ type: [RecordInputDto] })
  @IsArray()
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => RecordInputDto)
  records: RecordInputDto[];

  @ApiPropertyOptional({ description: 'Chốt điểm danh (khóa mã, ghi nhận chính thức)' })
  @IsOptional()
  @IsBoolean()
  finalize?: boolean;
}

export class CheckinDto {
  @ApiProperty({ example: '482913' })
  @Transform(({ value }) => (typeof value === 'string' ? value.replace(/\D/g, '') : value))
  @Matches(/^\d{6}$/, { message: 'Mã điểm danh gồm 6 chữ số' })
  code: string;
}
