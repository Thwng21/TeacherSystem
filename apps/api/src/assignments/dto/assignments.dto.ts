import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import {
  ArrayMaxSize,
  ArrayMinSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsIn,
  IsInt,
  IsNumber,
  IsObject,
  IsOptional,
  IsString,
  IsUUID,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';
import { ASSESSMENT_KINDS, ASSIGNMENT_MODES, type AssessmentKind, type AssignmentMode } from '@teacheros/shared';

const clean = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : value);
const VISIBILITY = ['HIDDEN', 'SCORE_ONLY', 'FULL_AFTER_DUE', 'FULL_IMMEDIATE'] as const;
type Visibility = (typeof VISIBILITY)[number];

class AssignmentFields {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @ApiPropertyOptional({ enum: ASSESSMENT_KINDS })
  @IsOptional()
  @IsIn(ASSESSMENT_KINDS as unknown as string[], { message: 'Loại đánh giá không hợp lệ' })
  assessmentKind?: AssessmentKind;

  @ApiPropertyOptional({ description: 'Thang điểm (10; đề chứng chỉ: 200, 300, 495, 990…)', default: 10 })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  @Min(1)
  @Max(1000)
  totalPoints?: number;

  @ApiPropertyOptional({ description: 'Giới hạn thời gian làm bài (phút); bỏ trống = không giới hạn' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(300)
  timeLimitMinutes?: number | null;

  @ApiPropertyOptional({ description: 'Số lần làm tối đa', default: 1 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(20)
  maxAttempts?: number;

  @ApiPropertyOptional({ enum: VISIBILITY })
  @IsOptional()
  @IsIn(VISIBILITY as unknown as string[])
  resultVisibility?: Visibility;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  shuffleQuestions?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  shuffleOptions?: boolean;

  @ApiPropertyOptional({ description: 'Câu hỏi của đề — xem packages/shared/src/assessment.ts' })
  @IsOptional()
  @IsArray()
  questions?: unknown[];

  @ApiPropertyOptional({ description: 'Bố cục in đề — xem packages/shared/src/exam-layout.ts' })
  @IsOptional()
  @IsObject()
  paperLayout?: Record<string, unknown>;
}

export class CreateAssignmentDto extends AssignmentFields {
  @ApiProperty({ example: 'Kiểm tra 15 phút – Bài 3' })
  @Transform(clean)
  @IsString()
  @MaxLength(200)
  title: string;

  @ApiProperty({ enum: ASSIGNMENT_MODES, description: 'PAPER = làm trên giấy (nhập điểm); ONLINE = làm trên hệ thống' })
  @IsIn(ASSIGNMENT_MODES as unknown as string[], { message: 'Hình thức không hợp lệ' })
  mode: AssignmentMode;
}

export class UpdateAssignmentDto extends AssignmentFields {
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(clean)
  @IsString()
  @MaxLength(200)
  title?: string;

  @ApiPropertyOptional({ enum: ['DRAFT', 'PUBLISHED', 'CLOSED'] })
  @IsOptional()
  @IsIn(['DRAFT', 'PUBLISHED', 'CLOSED'])
  status?: 'DRAFT' | 'PUBLISHED' | 'CLOSED';
}

export class AssignClassesDto {
  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayMinSize(1, { message: 'Chọn ít nhất một lớp' })
  @ArrayMaxSize(30)
  @IsUUID('all', { each: true })
  classIds: string[];

  @ApiPropertyOptional({ type: [String], description: 'Chỉ giao cho các học sinh này (theo từng lớp); bỏ trống = cả lớp' })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(500)
  @IsUUID('all', { each: true })
  studentIds?: string[];

  @ApiPropertyOptional({ description: 'Thời điểm mở bài' })
  @IsOptional()
  @IsDateString({}, { message: 'Thời điểm mở không hợp lệ' })
  openAt?: string;

  @ApiPropertyOptional({ description: 'Hạn nộp; bỏ trống = không hạn' })
  @IsOptional()
  @IsDateString({}, { message: 'Hạn nộp không hợp lệ' })
  dueAt?: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  allowLate?: boolean;
}

/** Đổi người nhận của một lớp đã giao: rỗng = cả lớp. */
export class SetTargetsDto {
  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayMaxSize(500)
  @IsUUID('all', { each: true })
  studentIds: string[];
}

export class ScoreRowDto {
  @ApiProperty()
  @IsUUID()
  studentId: string;

  @ApiPropertyOptional({ description: 'Điểm; null = chưa có điểm / xóa điểm' })
  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 }, { message: 'Điểm tối đa 2 chữ số thập phân' })
  @Min(0)
  @Max(1000)
  score?: number | null;

  @ApiPropertyOptional({ description: 'Vắng kiểm tra' })
  @IsOptional()
  @IsBoolean()
  absent?: boolean;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  comment?: string;
}

export class SaveScoresDto {
  @ApiProperty({ type: [ScoreRowDto] })
  @IsArray()
  @ArrayMaxSize(200)
  @ValidateNested({ each: true })
  @Type(() => ScoreRowDto)
  rows: ScoreRowDto[];
}

export class ScanRowDto {
  @ApiProperty()
  @IsUUID()
  studentId: string;

  @ApiPropertyOptional({ nullable: true, description: 'Mã đề; null = đề không có mã' })
  @IsOptional()
  @IsInt()
  code?: number | null;

  @ApiProperty({ description: 'Câu trả lời theo mã câu (theo thứ tự phương án của mã đề)' })
  @IsObject()
  answers: Record<string, unknown>;

  @ApiPropertyOptional({ description: 'Điểm các câu chấm tay theo mã câu' })
  @IsOptional()
  @IsObject()
  manual?: Record<string, number | null>;
}

export class SaveScansDto {
  @ApiProperty({ type: [ScanRowDto] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(60)
  @ValidateNested({ each: true })
  @Type(() => ScanRowDto)
  rows: ScanRowDto[];
}

export class PublishDto {
  @ApiProperty({ description: 'true = trả bài (công bố điểm); false = thu hồi' })
  @IsBoolean()
  publish: boolean;
}

export class ManualGradeDto {
  @ApiPropertyOptional({ description: 'Điểm chấm tay theo mã câu (ghi đè điểm tự chấm)' })
  @IsOptional()
  @IsObject()
  manual?: Record<string, number | null>;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  comment?: string;
}

export class SaveAnswersDto {
  @ApiProperty({ description: 'Câu trả lời theo mã câu' })
  @IsObject()
  answers: Record<string, unknown>;
}

export class GradebookQueryDto {
  @ApiProperty()
  @IsUUID()
  classId: string;
}
