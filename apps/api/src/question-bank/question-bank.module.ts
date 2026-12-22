import { Body, Controller, Get, HttpCode, Module, Param, ParseUUIDPipe, Patch, Post, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { AssignmentsModule } from '../assignments/assignments.module';
import { CurrentUser, ReqMeta, Roles } from '../common/decorators';
import type { AuthUser, RequestMeta } from '../common/types/auth-user';
import { AddBankDto, BankQueryDto, BulkBankDto, CreateFromMatrixDto, MatrixDto, PickBankDto, RenameTopicDto, UpdateBankDto } from './question-bank.dto';
import { QuestionBankService } from './question-bank.service';

@ApiTags('Question bank')
@ApiBearerAuth()
@Roles('TEACHER')
@Controller('question-bank')
export class QuestionBankController {
  constructor(private readonly bank: QuestionBankService) {}

  @Get()
  @ApiOperation({ summary: 'Câu hỏi trong ngân hàng của giáo viên' })
  list(@CurrentUser() user: AuthUser, @Query() q: BankQueryDto) {
    return this.bank.list(user, q);
  }

  @Get('facets')
  @ApiOperation({ summary: 'Số câu theo khối, chủ đề, dạng, mức độ' })
  facets(@CurrentUser() user: AuthUser) {
    return this.bank.facets(user);
  }

  @Post()
  @ApiOperation({ summary: 'Thêm câu (tự bỏ câu trùng)' })
  add(@CurrentUser() user: AuthUser, @Body() dto: AddBankDto, @ReqMeta() m: RequestMeta) {
    return this.bank.add(user, dto, m);
  }

  @Post('bulk')
  @HttpCode(200)
  @ApiOperation({ summary: 'Phân loại lại hoặc xóa nhiều câu' })
  bulk(@CurrentUser() user: AuthUser, @Body() dto: BulkBankDto, @ReqMeta() m: RequestMeta) {
    return this.bank.bulk(user, dto, m);
  }

  @Post('restore')
  @HttpCode(200)
  @ApiOperation({ summary: 'Hoàn tác xóa (trong 24 giờ)' })
  restore(@CurrentUser() user: AuthUser, @Body() dto: PickBankDto) {
    return this.bank.restore(user, dto.ids);
  }

  @Post('topics/rename')
  @HttpCode(200)
  @ApiOperation({ summary: 'Đổi tên / gộp chủ đề' })
  rename(@CurrentUser() user: AuthUser, @Body() dto: RenameTopicDto) {
    return this.bank.renameTopic(user, dto);
  }

  @Post('take')
  @HttpCode(200)
  @ApiOperation({ summary: 'Lấy bản sao các câu để chèn vào đề' })
  take(@CurrentUser() user: AuthUser, @Body() dto: PickBankDto) {
    return this.bank.take(user, dto.ids);
  }

  @Post('matrix/preview')
  @HttpCode(200)
  @ApiOperation({ summary: 'Rút thử theo ma trận' })
  preview(@CurrentUser() user: AuthUser, @Body() dto: MatrixDto) {
    return this.bank.preview(user, dto);
  }

  @Post('matrix/create')
  @ApiOperation({ summary: 'Tạo đề từ ma trận' })
  create(@CurrentUser() user: AuthUser, @Body() dto: CreateFromMatrixDto, @ReqMeta() m: RequestMeta) {
    return this.bank.createExam(user, dto, m);
  }

  @Patch(':id')
  @ApiOperation({ summary: 'Sửa nội dung hoặc phân loại một câu' })
  update(@CurrentUser() user: AuthUser, @Param('id', ParseUUIDPipe) id: string, @Body() dto: UpdateBankDto) {
    return this.bank.update(user, id, dto);
  }
}

@Module({ imports: [AssignmentsModule], controllers: [QuestionBankController], providers: [QuestionBankService] })
export class QuestionBankModule {}
