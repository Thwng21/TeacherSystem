import { INestApplication, ValidationPipe, VersioningType } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import cookieParser from 'cookie-parser';
import helmet from 'helmet';
import { AppConfig } from './config/app-config';

/** Cấu hình dùng chung cho main.ts và e2e test để môi trường test giống thật. */
export function setupApp(app: INestApplication, config: AppConfig): void {
  const express = app as NestExpressApplication;
  // "1", "2"… = số hop proxy tin cậy; "true"/"false" = tin mọi proxy / không tin; còn lại là danh sách IP/subnet như "loopback".
  // (Chuỗi "true" đưa thẳng cho Express sẽ bị hiểu là địa chỉ IP và làm sập máy chủ.)
  const tp = config.trustProxy.trim().toLowerCase();
  express.set('trust proxy', /^\d+$/.test(tp) ? Number(tp) : tp === 'true' ? true : tp === 'false' ? false : config.trustProxy);
  express.disable('x-powered-by');
  // Xuất PDF gửi kèm HTML tờ đề (vài trăm KB) — nới giới hạn JSON mặc định 100 KB
  express.useBodyParser('json', { limit: '16mb' }); // đề tới 1.000 câu

  app.setGlobalPrefix('api');
  app.enableVersioning({ type: VersioningType.URI, defaultVersion: '1' });

  app.use(helmet({ contentSecurityPolicy: config.nodeEnv === 'production' ? undefined : false }));
  app.use(cookieParser());
  app.enableCors({
    origin: [config.webOrigin],
    credentials: true,
    methods: ['GET', 'POST', 'PATCH', 'PUT', 'DELETE'],
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      stopAtFirstError: false,
    }),
  );

  if (config.swaggerEnabled) {
    const doc = new DocumentBuilder()
      .setTitle('TeacherOS API')
      .setDescription('Personal Teaching Management Platform — Teaching Workspace of Thầy Thương')
      .setVersion('1.0')
      .addBearerAuth()
      .addCookieAuth('tos_rt')
      .build();
    SwaggerModule.setup('api/docs', app, SwaggerModule.createDocument(app, doc), {
      swaggerOptions: { persistAuthorization: false },
    });
  }
}
