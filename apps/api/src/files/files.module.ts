import { Global, Module } from '@nestjs/common';
import { ExportsController } from './exports.controller';
import { FilesController } from './files.controller';
import { PdfService } from './pdf.service';
import { StorageService } from './storage.service';

@Global()
@Module({ controllers: [FilesController, ExportsController], providers: [StorageService, PdfService], exports: [StorageService] })
export class FilesModule {}
