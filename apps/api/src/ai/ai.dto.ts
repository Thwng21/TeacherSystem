import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsIn, IsObject, IsOptional, IsString, IsUUID, MaxLength, MinLength, ValidateNested } from 'class-validator';
import { AI_TOOLS, type AiContextType } from '@teacheros/shared';

export class AiContextDto {
  @ApiProperty({ enum: ['class', 'lesson_plan', 'assignment'] })
  @IsIn(['class', 'lesson_plan', 'assignment'])
  type: AiContextType;

  @ApiProperty()
  @IsUUID()
  id: string;
}

export class ChatDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsUUID()
  conversationId?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(12_000)
  message?: string;

  @ApiPropertyOptional({ enum: AI_TOOLS.map((t) => t.id) })
  @IsOptional()
  @IsIn(AI_TOOLS.map((t) => t.id))
  tool?: string;

  /** Giá trị ô nhập của công cụ — được làm sạch và giới hạn độ dài trong buildToolPrompt */
  @ApiPropertyOptional()
  @IsOptional()
  @IsObject()
  values?: Record<string, unknown>;

  @ApiPropertyOptional({ type: AiContextDto })
  @IsOptional()
  @ValidateNested()
  @Type(() => AiContextDto)
  context?: AiContextDto;
}

export class RenameDto {
  @ApiProperty()
  @IsString()
  @MinLength(1)
  @MaxLength(200)
  title: string;
}
