import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { LessonPhase, LessonPlanStatus } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsBoolean, IsEnum, IsIn, IsInt, IsOptional, IsString, IsUUID, Length, Max, MaxLength, Min, ValidateNested } from 'class-validator';

const clean = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : value);
const nullIfEmpty = ({ value }: { value: unknown }) => (value === '' ? null : value);
const LONG = 20000;

export class LessonPlanQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(100)
  search?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(12)
  gradeLevel?: number;
}

export class CreateLessonPlanDto {
  @ApiProperty({ example: 'Bài 1. Thông tin và dữ liệu' })
  @Transform(clean)
  @IsString()
  @Length(1, 200, { message: 'Tên bài từ 1 đến 200 ký tự' })
  title: string;

  @ApiProperty({ example: 6 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(12)
  gradeLevel: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(nullIfEmpty)
  @IsUUID()
  curriculumLessonId?: string | null;

  @ApiPropertyOptional({ example: 45 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(5)
  @Max(600)
  durationMinutes?: number;

  @ApiPropertyOptional({ enum: ['CV5512', 'BLANK'] })
  @IsOptional()
  @IsIn(['CV5512', 'BLANK'])
  template?: 'CV5512' | 'BLANK';
}

export class ActivityInputDto {
  @ApiProperty({ enum: LessonPhase })
  @IsEnum(LessonPhase)
  phase: LessonPhase;

  @ApiProperty()
  @Transform(clean)
  @IsString()
  @Length(1, 200, { message: 'Tên hoạt động từ 1 đến 200 ký tự' })
  title: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(LONG)
  objective?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(LONG)
  content?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(LONG)
  organization?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(LONG)
  product?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(LONG)
  assessment?: string | null;

  @ApiProperty()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(600)
  durationMinutes: number;
}

export class SaveLessonPlanDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(clean)
  @IsString()
  @Length(1, 200, { message: 'Tên bài từ 1 đến 200 ký tự' })
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(clean)
  @IsString()
  @Length(1, 60)
  subject?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(12)
  gradeLevel?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(5)
  @Max(600)
  durationMinutes?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(nullIfEmpty)
  @IsUUID()
  curriculumLessonId?: string | null;

  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(LONG) objectives?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(LONG) knowledge?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(LONG) competencies?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(LONG) qualities?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(LONG) equipment?: string | null;
  @ApiPropertyOptional() @IsOptional() @IsString() @MaxLength(LONG) materials?: string | null;

  @ApiPropertyOptional({ enum: LessonPlanStatus })
  @IsOptional()
  @IsEnum(LessonPlanStatus)
  status?: LessonPlanStatus;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  isTemplate?: boolean;

  @ApiPropertyOptional({ type: [ActivityInputDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(30)
  @ValidateNested({ each: true })
  @Type(() => ActivityInputDto)
  activities?: ActivityInputDto[];
}
