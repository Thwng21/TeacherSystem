import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser, Roles } from '../common/decorators';
import type { AuthUser } from '../common/types/auth-user';
import { TeachersService } from './teachers.service';

@ApiTags('Teachers')
@ApiBearerAuth()
@Controller('teachers')
export class TeachersController {
  constructor(private readonly teachers: TeachersService) {}

  @Get()
  @Roles('SYSTEM_ADMIN', 'TEACHER', 'OFFICE')
  @ApiOperation({ summary: 'Danh sách giáo viên (để phân công lớp)' })
  list(@CurrentUser() user: AuthUser) {
    return this.teachers.list(user);
  }
}
