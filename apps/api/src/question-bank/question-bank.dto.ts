import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, ArrayNotEmpty, IsArray, IsBoolean, IsIn, IsInt, IsNumber, IsObject, IsOptional, IsString, IsUUID, Length, Max, MaxLength, Min } from 'class-validator';
import { ASSESSMENT_KINDS, ASSIGNMENT_MODES, BANK_LEVELS, BANK_MAX_IMPORT, QUESTION_TYPES, type AssessmentKind, type AssessmentQuestionType, type AssignmentMode, type BankLevel } from '@teacheros/shared';
import { PaginationQueryDto } from '../common/dto/pagination.dto';

const clean = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.normalize('NFC').replace(/\s+/g, ' ').trim() : value);
const cleanTags = ({ value }: { value: unknown }) =>
  Array.isArray(value) ? [...new Set(value.filter((x): x is string => typeof x === 'string').map((x) => x.normalize('NFC').replace(/\s+/g, ' ').trim()).filter(Boolean))] : value;

export class BankQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ enum: QUESTION_TYPES })
  @IsOptional()
  @IsIn(QUESTION_TYPES)
  type?: AssessmentQuestionType;

  @ApiPropertyOptional({ enum: BANK_LEVELS })
  @IsOptional()
  @IsIn(BANK_LEVELS)
  level?: BankLevel;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  gradeLevel?: number;

  @ApiPropertyOptional({ description: 'Tên chủ đề; "-" = chưa phân chủ đề' })
  @IsOptional()
  @IsString()
  @MaxLength(120)
  topic?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(60)
  subject?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(40)
  tag?: string;

  @ApiPropertyOptional({ enum: ['new', 'used', 'unused'] })
  @IsOptional()
  @IsIn(['new', 'used', 'unused'])
  sort?: 'new' | 'used' | 'unused';
}

/** Phân loại dùng chung cho thêm câu, sửa câu và sửa hàng loạt (bỏ trống = không đổi). */
export class BankMetaDto {
  @ApiPropertyOptional({ enum: BANK_LEVELS })
  @IsOptional()
  @IsIn(BANK_LEVELS)
  level?: BankLevel;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(12)
  gradeLevel?: number | null;

  @ApiPropertyOptional({ nullable: true })
  @IsOptional()
  @Transform((p) => clean(p) || null)
  @IsString()
  @MaxLength(120)
  topic?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(clean)
  @IsString()
  @Length(1, 60)
  subject?: string;

  @ApiPropertyOptional({ type: [String] })
  @IsOptional()
  @Transform(cleanTags)
  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  @MaxLength(40, { each: true })
  tags?: string[];
}

export class AddBankDto extends BankMetaDto {
  @ApiProperty({ description: 'Danh sách câu (AssessmentQuestion)' })
  @IsArray()
  @ArrayNotEmpty({ message: 'Chưa có câu hỏi nào' })
  @ArrayMaxSize(BANK_MAX_IMPORT, { message: `Mỗi lần thêm tối đa ${BANK_MAX_IMPORT} câu` })
  questions: unknown[];

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(clean)
  @IsString()
  @MaxLength(200)
  source?: string;
}

export class UpdateBankDto extends BankMetaDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  question?: Record<string, unknown>;
}

export class BulkBankDto extends BankMetaDto {
  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(500)
  @IsUUID('all', { each: true })
  ids: string[];

  @ApiPropertyOptional({ description: 'true = xóa các câu đã chọn' })
  @IsOptional()
  @IsBoolean()
  remove?: boolean;

  @ApiPropertyOptional({ type: [String], description: 'Thêm thẻ (giữ thẻ cũ)' })
  @IsOptional()
  @Transform(cleanTags)
  @IsArray()
  @ArrayMaxSize(10)
  @IsString({ each: true })
  @MaxLength(40, { each: true })
  addTags?: string[];
}

export class RenameTopicDto {
  @ApiProperty()
  @IsString()
  @Length(1, 120)
  from: string;

  @ApiProperty()
  @Transform(clean)
  @IsString()
  @Length(1, 120)
  to: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  gradeLevel?: number;
}

export class PickBankDto {
  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayNotEmpty()
  @ArrayMaxSize(300)
  @IsUUID('all', { each: true })
  ids: string[];
}

export class MatrixDto {
  @ApiProperty({ description: 'MatrixCell[]' })
  @IsArray()
  cells: unknown[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  gradeLevel?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(60)
  subject?: string;

  @ApiPropertyOptional({ description: 'Đổi seed để rút bộ câu khác' })
  @IsOptional()
  @IsString()
  @MaxLength(40)
  seed?: string;
}

export class CreateFromMatrixDto extends MatrixDto {
  @ApiProperty()
  @Transform(clean)
  @IsString()
  @Length(1, 200, { message: 'Nhập tên đề' })
  title: string;

  @ApiProperty({ enum: ASSIGNMENT_MODES })
  @IsIn(ASSIGNMENT_MODES)
  mode: AssignmentMode;

  @ApiPropertyOptional({ enum: ASSESSMENT_KINDS })
  @IsOptional()
  @IsIn(ASSESSMENT_KINDS)
  assessmentKind?: AssessmentKind;

  @ApiPropertyOptional()
  @IsOptional()
  @IsInt()
  @Min(1)
  @Max(300)
  timeLimitMinutes?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(1000)
  totalPoints?: number;
}
