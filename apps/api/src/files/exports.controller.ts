import { Body, Controller, HttpCode, Post, StreamableFile } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { IsOptional, IsString, MaxLength } from 'class-validator';
import { Roles } from '../common/decorators';
import { PdfService } from './pdf.service';

export class PdfExportDto {
  /** Toàn bộ HTML tờ đề (kèm CSS in) */
  @IsString()
  @MaxLength(12_000_000)
  html!: string;

  @IsOptional()
  @IsString()
  @MaxLength(200)
  title?: string;
}

@ApiTags('Files')
@Controller('exports')
export class ExportsController {
  constructor(private readonly pdf: PdfService) {}

  @Post('pdf')
  @HttpCode(200)
  @Roles('TEACHER', 'SYSTEM_ADMIN', 'OFFICE')
  @ApiOperation({ summary: 'Tạo file PDF từ HTML tờ đề (in bằng Chrome/Edge chạy ẩn trên máy chủ)' })
  async toPdf(@Body() dto: PdfExportDto) {
    const buf = await this.pdf.render(dto.html);
    const name = (dto.title || 'de-kiem-tra').replace(/[\\/:*?"<>|\r\n]+/g, '-').slice(0, 80);
    return new StreamableFile(buf, {
      type: 'application/pdf',
      disposition: `attachment; filename="de-kiem-tra.pdf"; filename*=UTF-8''${encodeURIComponent(name)}.pdf`,
      length: buf.length,
    });
  }
}
