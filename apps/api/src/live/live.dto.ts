import { ApiProperty, ApiPropertyOptional } from '@nestjs/swagger';
import { Type } from 'class-transformer';
import { IsBoolean, IsDefined, IsInt, IsOptional, IsUUID, Max, Min } from 'class-validator';
import { LIVE_DEFAULT_SECONDS, LIVE_MAX_SECONDS, LIVE_MIN_SECONDS } from '@teacheros/shared';

export class CreateLiveDto {
  @ApiProperty()
  @IsUUID('4', { message: 'Trò chơi không hợp lệ' })
  gameId: string;

  @ApiProperty()
  @IsUUID('4', { message: 'Lớp không hợp lệ' })
  classId: string;

  @ApiProperty({ description: 'Thời lượng trận (giây)', default: LIVE_DEFAULT_SECONDS })
  @Type(() => Number)
  @IsInt()
  @Min(LIVE_MIN_SECONDS, { message: `Thời gian ít nhất ${LIVE_MIN_SECONDS} giây` })
  @Max(LIVE_MAX_SECONDS, { message: 'Thời gian tối đa 60 phút' })
  durationSeconds: number;
}

export class ExtendLiveDto {
  @ApiProperty({ description: 'Số giây cộng thêm (âm = bớt)' })
  @Type(() => Number)
  @IsInt()
  @Min(-1800)
  @Max(1800)
  seconds: number;
}

export class LiveProgressDto {
  @ApiProperty({ description: 'Toàn bộ bài làm hiện tại theo mẫu trò chơi' })
  @IsDefined({ message: 'Thiếu câu trả lời' })
  answers: unknown;

  @ApiPropertyOptional({ description: 'Học sinh đã làm xong / bấm nộp' })
  @IsOptional()
  @IsBoolean()
  final?: boolean;
}
