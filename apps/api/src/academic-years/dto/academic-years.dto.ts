import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import {
  ArrayMaxSize,
  IsArray,
  IsBoolean,
  IsDateString,
  IsInt,
  IsOptional,
  IsString,
  IsUUID,
  Matches,
  Max,
  MaxLength,
  Min,
  ValidateNested,
} from 'class-validator';

export class TermInputDto {
  @ApiProperty({ example: 'Học kỳ I' })
  @IsString()
  @MaxLength(40)
  name: string;

  @ApiProperty({ example: 1 })
  @IsInt()
  @Min(1)
  @Max(4)
  order: number;

  @ApiProperty({ example: '2026-09-05' })
  @IsDateString({ strict: true }, { message: 'Ngày bắt đầu học kỳ không hợp lệ' })
  startDate: string;

  @ApiProperty({ example: '2027-01-16' })
  @IsDateString({ strict: true }, { message: 'Ngày kết thúc học kỳ không hợp lệ' })
  endDate: string;
}

export class CreateAcademicYearDto {
  @ApiProperty()
  @IsUUID()
  schoolId: string;

  @ApiProperty({ example: '2026-2027' })
  @Matches(/^\d{4}-\d{4}$/, { message: 'Tên năm học có dạng 2026-2027' })
  name: string;

  @ApiProperty({ example: '2026-09-05' })
  @IsDateString({ strict: true })
  startDate: string;

  @ApiProperty({ example: '2027-05-31' })
  @IsDateString({ strict: true })
  endDate: string;

  @ApiPropertyOptional({ default: false })
  @IsOptional()
  @IsBoolean()
  isCurrent?: boolean;

  @ApiPropertyOptional({ type: [TermInputDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(4)
  @ValidateNested({ each: true })
  @Type(() => TermInputDto)
  terms?: TermInputDto[];
}

export class UpdateAcademicYearDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString({ strict: true })
  startDate?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsDateString({ strict: true })
  endDate?: string;
}

export class AcademicYearsQueryDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  schoolId?: string;
}
