import { Controller, Get } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser, Roles } from '../common/decorators';
import type { AuthUser } from '../common/types/auth-user';
import { DashboardService } from './dashboard.service';

@ApiTags('Dashboard')
@ApiBearerAuth()
@Controller('dashboard')
export class DashboardController {
  constructor(private readonly dashboard: DashboardService) {}

  @Get('teacher')
  @Roles('TEACHER', 'SYSTEM_ADMIN')
  @ApiOperation({ summary: 'Dữ liệu dashboard giáo viên' })
  teacher(@CurrentUser() user: AuthUser) {
    return this.dashboard.teacher(user);
  }

  @Get('student')
  @Roles('STUDENT')
  @ApiOperation({ summary: 'Dữ liệu dashboard học sinh' })
  student(@CurrentUser() user: AuthUser) {
    return this.dashboard.student(user);
  }
}
