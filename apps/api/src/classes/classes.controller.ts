import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
  StreamableFile,
  UploadedFile,
  UseInterceptors,
} from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBearerAuth, ApiBody, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { CurrentUser, ReqMeta, Roles } from '../common/decorators';
import type { AuthUser, RequestMeta } from '../common/types/auth-user';
import { ClassStudentsQueryDto, StudentInputDto } from '../students/dto/students.dto';
import { ClassesService } from './classes.service';
import { AssignTeacherDto, ClassesQueryDto, CreateClassDto, ImportQueryDto, IssueCredentialsDto, UpdateClassDto } from './dto/classes.dto';

const XLSX_MIME = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';

function xlsx(buffer: Buffer, filename: string): StreamableFile {
  return new StreamableFile(buffer, {
    type: XLSX_MIME,
    disposition: `attachment; filename="${filename.replace(/[^\w.-]/g, '_')}"; filename*=UTF-8''${encodeURIComponent(filename)}`,
    length: buffer.length,
  });
}

@ApiTags('Classes')
@ApiBearerAuth()
@Roles('SYSTEM_ADMIN', 'TEACHER')
@Controller('classes')
export class ClassesController {
  constructor(private readonly classes: ClassesService) {}

  @Roles('SYSTEM_ADMIN', 'TEACHER', 'OFFICE')
  @Get()
  @ApiOperation({ summary: 'Danh sách lớp (giáo viên: lớp được phân công)' })
  list(@CurrentUser() user: AuthUser, @Query() q: ClassesQueryDto) {
    return this.classes.list(user, q);
  }

  @Roles('SYSTEM_ADMIN', 'TEACHER', 'OFFICE')
  @Post()
  @ApiOperation({ summary: 'Tạo lớp' })
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateClassDto, @ReqMeta() meta: RequestMeta) {
    return this.classes.create(user, dto, meta);
  }

  @Roles('SYSTEM_ADMIN', 'TEACHER', 'OFFICE')
  @Get(':id')
  @ApiOperation({ summary: 'Chi tiết lớp' })
  get(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.classes.get(user, id);
  }

  @Roles('SYSTEM_ADMIN', 'TEACHER', 'OFFICE')
  @Patch(':id')
  @ApiOperation({ summary: 'Cập nhật lớp' })
  update(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateClassDto, @ReqMeta() meta: RequestMeta) {
    return this.classes.update(user, id, dto, meta);
  }

  @Delete(':id')
  @HttpCode(204)
  @Roles('SYSTEM_ADMIN')
  @ApiOperation({ summary: 'Lưu trữ (xóa mềm) lớp' })
  async remove(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @ReqMeta() meta: RequestMeta) {
    await this.classes.remove(user, id, meta);
  }

  @Roles('SYSTEM_ADMIN', 'TEACHER', 'OFFICE')
  @Get(':id/students')
  @ApiOperation({ summary: 'Danh sách học sinh của lớp' })
  roster(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Query() q: ClassStudentsQueryDto) {
    return this.classes.roster(user, id, q);
  }

  @Roles('SYSTEM_ADMIN', 'TEACHER', 'OFFICE')
  @Post(':id/students')
  @ApiOperation({ summary: 'Thêm một học sinh (tạo tài khoản hoặc ghi danh theo mã)' })
  addStudent(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: StudentInputDto, @ReqMeta() meta: RequestMeta) {
    return this.classes.addStudent(user, id, dto, meta);
  }

  @Roles('SYSTEM_ADMIN', 'TEACHER', 'OFFICE')
  @Post(':id/students/import')
  @HttpCode(200)
  @ApiOperation({ summary: 'Nhập danh sách từ Excel (.xlsx). dryRun=true để xem trước.' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({ schema: { type: 'object', properties: { file: { type: 'string', format: 'binary' } } } })
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 2 * 1024 * 1024, files: 1 } }))
  importStudents(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() q: ImportQueryDto,
    @UploadedFile() file: Express.Multer.File | undefined,
    @ReqMeta() meta: RequestMeta,
  ) {
    return this.classes.importStudents(user, id, file, q.dryRun, meta);
  }

  @Roles('SYSTEM_ADMIN', 'TEACHER', 'OFFICE')
  @Get(':id/students/import-template')
  @ApiOperation({ summary: 'Tải file mẫu nhập danh sách' })
  async template(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string) {
    const { buffer, filename } = await this.classes.template(user, id);
    return xlsx(buffer, filename);
  }

  @Roles('SYSTEM_ADMIN', 'TEACHER', 'OFFICE')
  @Get(':id/students/export')
  @ApiOperation({ summary: 'Xuất danh sách lớp ra Excel (không chứa mật khẩu)' })
  async export(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @ReqMeta() meta: RequestMeta) {
    const { buffer, filename } = await this.classes.export(user, id, meta);
    return xlsx(buffer, filename);
  }

  @Roles('SYSTEM_ADMIN', 'TEACHER', 'OFFICE')
  @Post(':id/credentials')
  @HttpCode(200)
  @ApiOperation({ summary: 'Cấp mật khẩu tạm hàng loạt (trả về một lần)' })
  issueCredentials(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: IssueCredentialsDto, @ReqMeta() meta: RequestMeta) {
    return this.classes.issueCredentials(user, id, dto, meta);
  }

  @Post(':id/teachers')
  @Roles('SYSTEM_ADMIN', 'OFFICE')
  @ApiOperation({ summary: 'Phân công giáo viên cho lớp' })
  assignTeacher(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: AssignTeacherDto, @ReqMeta() meta: RequestMeta) {
    return this.classes.assignTeacher(user, id, dto, meta);
  }

  @Delete(':id/teachers/:teacherClassId')
  @HttpCode(204)
  @Roles('SYSTEM_ADMIN', 'OFFICE')
  @ApiOperation({ summary: 'Gỡ phân công giáo viên' })
  async unassignTeacher(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Param('teacherClassId', ParseUUIDPipe) teacherClassId: string,
    @ReqMeta() meta: RequestMeta,
  ) {
    await this.classes.unassignTeacher(user, id, teacherClassId, meta);
  }
}
