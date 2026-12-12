import 'reflect-metadata';
import { Logger } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';
import { APP_CONFIG, AppConfig } from './config/app-config';
import { setupApp } from './setup-app';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, { bufferLogs: false });
  const config = app.get<AppConfig>(APP_CONFIG);
  setupApp(app, config);
  app.enableShutdownHooks();
  await app.listen(config.port);
  const logger = new Logger('Bootstrap');
  logger.log(`TeacherOS API: http://localhost:${config.port}/api/v1`);
  if (config.swaggerEnabled) logger.log(`Swagger: http://localhost:${config.port}/api/docs`);
}

void bootstrap();
