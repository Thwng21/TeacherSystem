import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsInt, IsOptional, IsString, IsUrl, IsUUID, Max, MaxLength, Min } from 'class-validator';

const clean = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : value);
const emptyToUndef = ({ value }: { value: unknown }) => (value === '' || value === 'null' ? undefined : value);

/** Tạo tài liệu: gửi kèm file (multipart) HOẶC đường link */
export class CreateResourceDto {
  @ApiProperty()
  @Transform(clean)
  @IsString()
  @MaxLength(200)
  title: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(3000)
  description?: string;

  @ApiPropertyOptional({ description: 'Link (YouTube, Google Drive, Scratch…) khi không tải file' })
  @IsOptional()
  @Transform(emptyToUndef)
  @IsUrl({ protocols: ['http', 'https'], require_protocol: true }, { message: 'Đường link phải bắt đầu bằng http:// hoặc https://' })
  @MaxLength(500)
  url?: string;

  @ApiPropertyOptional({ description: 'Gắn vào bài trong danh mục (LIB_LESSONS.slug)' })
  @IsOptional()
  @Transform(emptyToUndef)
  @IsString()
  @MaxLength(80)
  lessonKey?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @Transform(emptyToUndef)
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(12)
  gradeLevel?: number;
}

export class UpdateResourceDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(clean)
  @IsString()
  @MaxLength(200)
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(3000)
  description?: string | null;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(1)
  @Max(12)
  gradeLevel?: number | null;
}

export class ShareDto {
  @ApiProperty({ type: [String] })
  @IsArray()
  @ArrayMinSize(1)
  @ArrayMaxSize(50)
  @IsUUID('all', { each: true })
  classIds: string[];

  @ApiPropertyOptional({ description: 'Lời dặn của thầy cô cho học sinh' })
  @IsOptional()
  @IsString()
  @MaxLength(3000)
  note?: string;
}
