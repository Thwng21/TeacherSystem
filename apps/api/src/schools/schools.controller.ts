import { Body, Controller, Get, Param, ParseUUIDPipe, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser, ReqMeta, Roles } from '../common/decorators';
import type { AuthUser, RequestMeta } from '../common/types/auth-user';
import { CreateSchoolDto, UpdateSchoolDto } from './dto/schools.dto';
import { SchoolsService } from './schools.service';

@ApiTags('Schools')
@ApiBearerAuth()
@Controller('schools')
export class SchoolsController {
  constructor(private readonly schools: SchoolsService) {}

  @Get()
  @Roles('SYSTEM_ADMIN', 'TEACHER')
  @ApiOperation({ summary: 'Danh sách trường (giáo viên: trường của mình)' })
  list(@CurrentUser() user: AuthUser) {
    return this.schools.list(user);
  }

  @Post()
  @Roles('SYSTEM_ADMIN')
  @ApiOperation({ summary: 'Tạo trường' })
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateSchoolDto, @ReqMeta() meta: RequestMeta) {
    return this.schools.create(user, dto, meta);
  }

  @Patch(':id')
  @Roles('SYSTEM_ADMIN')
  @ApiOperation({ summary: 'Cập nhật trường' })
  update(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateSchoolDto,
    @ReqMeta() meta: RequestMeta,
  ) {
    return this.schools.update(user, id, dto, meta);
  }
}
