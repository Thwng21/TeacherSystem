import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Transform, Type } from 'class-transformer';
import { ArrayMaxSize, ArrayMinSize, IsArray, IsBoolean, IsDateString, IsDefined, IsIn, IsInt, IsObject, IsOptional, IsString, IsUUID, MaxLength, Min, Max } from 'class-validator';
import { GAME_TEMPLATES, type GameTemplate } from '@teacheros/shared';

const clean = ({ value }: { value: unknown }) => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : value);

export class CreateGameDto {
  @ApiProperty({ example: 'Ôn tập: Các thiết bị vào – ra' })
  @Transform(clean)
  @IsString()
  @MaxLength(200)
  title: string;

  @ApiPropertyOptional({ description: 'Hướng dẫn cho học sinh' })
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;

  @ApiProperty({ enum: GAME_TEMPLATES })
  @IsIn(GAME_TEMPLATES as unknown as string[], { message: 'Mẫu trò chơi không hợp lệ' })
  template: GameTemplate;

  @ApiProperty({ description: 'Nội dung theo mẫu (xem packages/shared/src/games.ts)' })
  @IsObject()
  data: Record<string, unknown>;

  @ApiPropertyOptional({ description: 'Số lượt chơi tối đa; 0 = không giới hạn', default: 0 })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(50)
  maxAttempts?: number;

  @ApiPropertyOptional({ description: 'Cho học sinh xem đáp án ngay sau khi chơi', default: true })
  @IsOptional()
  @IsBoolean()
  showAnswers?: boolean;
}

export class UpdateGameDto {
  @ApiPropertyOptional()
  @IsOptional()
  @Transform(clean)
  @IsString()
  @MaxLength(200)
  title?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(1000)
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  data?: Record<string, unknown>;

  @ApiPropertyOptional()
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(50)
  maxAttempts?: number;

  @ApiPropertyOptional()
  @IsOptional()
  @IsBoolean()
  showAnswers?: boolean;

  @ApiPropertyOptional({ enum: ['DRAFT', 'PUBLISHED', 'CLOSED'] })
  @IsOptional()
  @IsIn(['DRAFT', 'PUBLISHED', 'CLOSED'])
  status?: 'DRAFT' | 'PUBLISHED' | 'CLOSED';
}

export class AssignGameDto {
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

  @ApiPropertyOptional({ description: 'Hạn chơi; bỏ trống = không hạn' })
  @IsOptional()
  @IsDateString({}, { message: 'Hạn không hợp lệ' })
  dueAt?: string;

  @ApiPropertyOptional({ description: 'Vẫn nhận lượt chơi sau hạn (đánh dấu trễ)', default: true })
  @IsOptional()
  @IsBoolean()
  allowLate?: boolean;
}

export class SubmitGameDto {
  @ApiProperty({ description: 'Câu trả lời theo mẫu trò chơi' })
  @IsDefined({ message: 'Thiếu câu trả lời' })
  answers: unknown;

  @ApiPropertyOptional({ description: 'Thời gian chơi (giây)' })
  @IsOptional()
  @Type(() => Number)
  @IsInt()
  @Min(0)
  @Max(36_000)
  durationSeconds?: number;
}
