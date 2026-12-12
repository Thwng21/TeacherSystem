import { BadRequestException, Controller, Get, Header, HttpCode, Param, ParseUUIDPipe, Post, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import { ApiBody, ApiConsumes, ApiOperation, ApiTags } from '@nestjs/swagger';
import { QUESTION_IMAGE_MAX_MB, questionImageUrl } from '@teacheros/shared';
import { CurrentUser, Public, Roles } from '../common/decorators';
import type { AuthUser } from '../common/types/auth-user';
import { StorageService } from './storage.service';

const MAX = QUESTION_IMAGE_MAX_MB * 1024 * 1024;

@ApiTags('Files')
@Controller('files')
export class FilesController {
  constructor(private readonly storage: StorageService) {}

  @Post('images')
  @HttpCode(201)
  @Roles('TEACHER', 'SYSTEM_ADMIN')
  @ApiOperation({ summary: 'Tải ảnh minh họa cho câu hỏi (PNG/JPG/GIF/WEBP, tối đa 5 MB)' })
  @ApiConsumes('multipart/form-data')
  @ApiBody({ schema: { type: 'object', properties: { file: { type: 'string', format: 'binary' } } } })
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: MAX + 1024, files: 1 } }))
  async upload(@CurrentUser() user: AuthUser, @UploadedFile() file: Express.Multer.File | undefined) {
    if (!file) throw new BadRequestException('Chưa chọn ảnh');
    const f = await this.storage.saveImage(file, user.id, MAX);
    return { id: f.id, url: questionImageUrl(f.id), name: f.originalName, size: f.sizeBytes };
  }

  /**
   * Phát ảnh đề công khai theo mã UUID (thẻ <img> không gửi được token).
   * Chỉ phục vụ file trong thư mục img/ — bài nộp của học sinh không lộ qua đường này.
   */
  @Get('images/:id')
  @Public()
  @Header('Cache-Control', 'public, max-age=31536000, immutable')
  @Header('X-Content-Type-Options', 'nosniff')
  image(@Param('id', ParseUUIDPipe) id: string) {
    return this.storage.streamImage(id);
  }
}
