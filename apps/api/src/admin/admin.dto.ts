import { ApiPropertyOptional } from '@nestjs/swagger';
import { IsIn, IsOptional, IsUUID } from 'class-validator';
import { PaginationQueryDto } from '../common/dto/pagination.dto';

export const ADMIN_ASSIGNMENT_KINDS = ['exam', 'game', 'scratch'] as const;
export type AdminAssignmentKind = (typeof ADMIN_ASSIGNMENT_KINDS)[number];

/** Danh sách nội dung toàn hệ thống: lọc theo giáo viên (Teacher.id) và loại. */
export class AdminContentQueryDto extends PaginationQueryDto {
  @ApiPropertyOptional({ description: 'Teacher.id của giáo viên tạo' })
  @IsOptional()
  @IsUUID()
  teacherId?: string;

  @ApiPropertyOptional({ enum: ADMIN_ASSIGNMENT_KINDS, description: 'Chỉ áp dụng cho đề/bài: exam = đề & bài kiểm tra, game = trò chơi, scratch = bài thực hành' })
  @IsOptional()
  @IsIn(ADMIN_ASSIGNMENT_KINDS)
  kind?: AdminAssignmentKind;
}
