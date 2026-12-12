import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';
import { CurriculumStatus } from '@prisma/client';
import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, IsArray, IsEnum, IsInt, IsOptional, IsString, IsUUID, Length, Max, MaxLength, Min, ValidateNested } from 'class-validator';

const clean = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : value);
const cleanOpt = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() || null : value);

export class CreateCurriculumDto {
  @ApiProperty({ example: 'Tin học 6 — Kết nối tri thức' })
  @Transform(clean)
  @IsString()
  @Length(1, 200, { message: 'Tên từ 1 đến 200 ký tự' })
  name: string;

  @ApiProperty({ example: 6 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(12)
  gradeLevel: number;

  @ApiPropertyOptional({ example: 'Tin học' })
  @IsOptional()
  @Transform(clean)
  @IsString()
  @Length(1, 60)
  subject?: string;

  @ApiPropertyOptional({ example: 'Kết nối tri thức với cuộc sống' })
  @IsOptional()
  @Transform(cleanOpt)
  @IsString()
  @MaxLength(120)
  textbookSeries?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  academicYearId?: string;

  @ApiPropertyOptional({ description: 'Mục lục dán từ SGK để tạo nhanh chủ đề và bài học' })
  @IsOptional()
  @IsString()
  @MaxLength(20000)
  outline?: string;
}

export class UpdateCurriculumDto extends PartialType(CreateCurriculumDto) {
  @ApiPropertyOptional({ enum: CurriculumStatus })
  @IsOptional()
  @IsEnum(CurriculumStatus)
  status?: CurriculumStatus;
}

export class LessonInputDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  id?: string;

  @ApiProperty()
  @Transform(clean)
  @IsString()
  @Length(1, 200, { message: 'Tên bài từ 1 đến 200 ký tự' })
  title: string;

  @ApiProperty({ example: 2 })
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(20)
  periods: number;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(60)
  plannedWeek?: number | null;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(4000)
  objectives?: string | null;
}

export class UnitInputDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(cleanOpt)
  @IsString()
  @MaxLength(20)
  code?: string | null;

  @ApiProperty()
  @Transform(clean)
  @IsString()
  @Length(1, 200, { message: 'Tên chủ đề từ 1 đến 200 ký tự' })
  title: string;

  @ApiProperty({ type: [LessonInputDto] })
  @IsArray()
  @ArrayMaxSize(80)
  @ValidateNested({ each: true })
  @Type(() => LessonInputDto)
  lessons: LessonInputDto[];
}

export class SaveStructureDto {
  @ApiProperty({ type: [UnitInputDto] })
  @IsArray()
  @ArrayMaxSize(40)
  @ValidateNested({ each: true })
  @Type(() => UnitInputDto)
  units: UnitInputDto[];
}

export class AssignClassesDto {
  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayMaxSize(40)
  @IsUUID('all', { each: true })
  classIds: string[];
}
