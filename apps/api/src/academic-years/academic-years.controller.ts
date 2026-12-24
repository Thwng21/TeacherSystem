import { Body, Controller, Get, HttpCode, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser, ReqMeta, Roles } from '../common/decorators';
import type { AuthUser, RequestMeta } from '../common/types/auth-user';
import { AcademicYearsService } from './academic-years.service';
import { AcademicYearsQueryDto, CreateAcademicYearDto, UpdateAcademicYearDto } from './dto/academic-years.dto';

@ApiTags('Academic years')
@ApiBearerAuth()
@Controller('academic-years')
export class AcademicYearsController {
  constructor(private readonly years: AcademicYearsService) {}

  @Get()
  @Roles('SYSTEM_ADMIN', 'TEACHER', 'OFFICE')
  @ApiOperation({ summary: 'Danh sách năm học (kèm học kỳ)' })
  list(@CurrentUser() user: AuthUser, @Query() q: AcademicYearsQueryDto) {
    return this.years.list(user, q);
  }

  @Post()
  @Roles('SYSTEM_ADMIN')
  @ApiOperation({ summary: 'Tạo năm học và học kỳ' })
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateAcademicYearDto, @ReqMeta() meta: RequestMeta) {
    return this.years.create(user, dto, meta);
  }

  @Patch(':id')
  @Roles('SYSTEM_ADMIN')
  @ApiOperation({ summary: 'Cập nhật thời gian năm học' })
  update(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateAcademicYearDto, @ReqMeta() meta: RequestMeta) {
    return this.years.update(user, id, dto, meta);
  }

  @Post(':id/set-current')
  @HttpCode(200)
  @Roles('SYSTEM_ADMIN')
  @ApiOperation({ summary: 'Đặt làm năm học hiện hành' })
  setCurrent(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @ReqMeta() meta: RequestMeta) {
    return this.years.setCurrent(user, id, meta);
  }
}
