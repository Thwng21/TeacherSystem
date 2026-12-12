import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsDateString, IsInt, IsOptional, IsString, IsUUID, Max, MaxLength, Min } from 'class-validator';

const clean = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : value);

class PracticeFields {
  @ApiPropertyOptional({ default: 'Scratch' })
  @IsOptional()
  @Transform(clean)
  @IsString()
  @MaxLength(40)
  platform?: string;

  @ApiPropertyOptional({ description: '1 làm quen … 5 sáng tạo' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(5)
  level?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(3000)
  objectives?: string;

  @ApiPropertyOptional({ description: '[{title, instruction}]' })
  @IsOptional()
  @IsArray()
  steps?: unknown[];

  @ApiPropertyOptional({ description: '[{criterion, points, description?}]' })
  @IsOptional()
  @IsArray()
  rubric?: unknown[];

  @ApiPropertyOptional({ description: 'Link dự án mẫu / dự án khởi đầu' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  starterUrl?: string | null;
}

export class CreatePracticeDto extends PracticeFields {
  @ApiProperty()
  @Transform(clean)
  @IsString()
  @MaxLength(200)
  title: string;
}

export class UpdatePracticeDto extends PracticeFields {
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(clean)
  @IsString()
  @MaxLength(200)
  title?: string;
}

export class AssignPracticeDto {
  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayMinSize(1, { message: 'Chọn ít nhất một lớp' })
  @ArrayMaxSize(30)
  @IsUUID('all', { each: true })
  classIds: string[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString({}, { message: 'Hạn nộp không hợp lệ' })
  dueAt?: string;

  @ApiPropertyOptional({ default: true })
  @IsOptional()
  @IsBoolean()
  allowLate?: boolean;
}

export class RubricGradeDto {
  @ApiProperty({ description: 'Điểm từng tiêu chí theo thứ tự rubric' })
  @IsArray()
  @ArrayMaxSize(20)
  scores: (number | null)[];

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  comment?: string;
}

export class ProgressDto {
  @ApiProperty({ description: 'Chỉ số các bước đã hoàn thành' })
  @IsArray()
  @ArrayMaxSize(30)
  @IsInt({ each: true })
  checked: number[];
}

export class SubmitPracticeDto {
  @ApiPropertyOptional({ description: 'Link dự án đã chia sẻ (Scratch…)' })
  @IsOptional()
  @IsString()
  @MaxLength(500)
  projectUrl?: string;

  @ApiPropertyOptional({ description: 'Lời nhắn cho thầy cô' })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  note?: string;
}
