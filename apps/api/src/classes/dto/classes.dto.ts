import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { TeacherClassRole } from '@prisma/client';
import { ArrayMaxSize, IsArray, IsBoolean, IsEnum, IsInt, IsOptional, IsString, IsUUID, Length, Max, MaxLength, Min } from 'class-validator';
import { MAX_GRADE, MIN_GRADE } from '@teacheros/shared';
import { PaginationQueryDto } from '../../common/dto/pagination.dto';

const clean = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : value);
/** Tên lớp tự do: chỉ chuẩn hóa Unicode và khoảng trắng, giữ nguyên chữ hoa/thường thầy cô nhập. */
const className = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.normalize('NFC').replace(/\s+/g, ' ').trim() : value);

export class CreateClassDto {
  @ApiProperty()
  @IsUUID()
  academicYearId: string;

  @ApiProperty({ example: '6A1', description: 'Tên tự do 1–60 ký tự: 6A1, 10 Tin, CLB Lập trình…' })
  @Transform(className)
  @IsString()
  @Length(1, 60, { message: 'Tên lớp từ 1 đến 60 ký tự' })
  name: string;

  @ApiProperty({ minimum: MIN_GRADE, maximum: MAX_GRADE })
  @Type(() => Number)
  @IsInt()
  @Min(MIN_GRADE, { message: `Khối lớp từ ${MIN_GRADE} đến ${MAX_GRADE}` })
  @Max(MAX_GRADE, { message: `Khối lớp từ ${MIN_GRADE} đến ${MAX_GRADE}` })
  gradeLevel: number;

  @ApiPropertyOptional({ description: 'Học kỳ của lớp; để trống/null = cả năm học', nullable: true })
  @IsOptional()
  @Transform(({ value }) => (value === '' ? null : value))
  @IsUUID('all', { message: 'Học kỳ không hợp lệ' })
  termId?: string | null;

  @ApiPropertyOptional({ example: 'Phòng Tin 1' })
  @IsOptional()
  @Transform(clean)
  @IsString()
  @MaxLength(40)
  room?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;
}

export class UpdateClassDto {
  @ApiPropertyOptional({ example: '6A1' })
  @IsOptional()
  @Transform(className)
  @IsString()
  @Length(1, 60, { message: 'Tên lớp từ 1 đến 60 ký tự' })
  name?: string;

  @ApiPropertyOptional({ description: 'Học kỳ của lớp; null = cả năm học', nullable: true })
  @IsOptional()
  @Transform(({ value }) => (value === '' ? null : value))
  @IsUUID('all', { message: 'Học kỳ không hợp lệ' })
  termId?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(clean)
  @IsString()
  @MaxLength(40)
  room?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(500)
  description?: string;
}

export class ClassesQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  academicYearId?: string;

  @ApiPropertyOptional({ description: 'Lọc lớp của học kỳ này (gồm cả lớp học cả năm)' })
  @IsOptional()
  @IsUUID()
  termId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(MIN_GRADE)
  @Max(MAX_GRADE)
  gradeLevel?: number;
}

export class AssignTeacherDto {
  @ApiProperty()
  @IsUUID()
  teacherId: string;

  @ApiProperty({ enum: TeacherClassRole, default: 'SUBJECT_TEACHER' })
  @IsEnum(TeacherClassRole)
  role: TeacherClassRole = 'SUBJECT_TEACHER';
}

export class IssueCredentialsDto {
  @ApiPropertyOptional({ type: [String], description: 'Để trống = áp dụng cho cả lớp (theo onlyNeverLoggedIn)' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(200)
  @IsUUID('4', { each: true })
  studentIds?: string[];

  @ApiPropertyOptional({ default: true, description: 'Chỉ học sinh chưa từng đăng nhập' })
  @IsOptional()
  @IsBoolean()
  onlyNeverLoggedIn?: boolean = true;
}

export class ImportQueryDto {
  @ApiPropertyOptional({ default: false, description: 'true = chỉ kiểm tra, không ghi dữ liệu' })
  @IsOptional()
  @Transform(({ value }) => value === true || value === 'true' || value === '1')
  @IsBoolean()
  dryRun: boolean = false;
}
