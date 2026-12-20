import { Module } from '@nestjs/common';
import { LiveController, StudentLiveController } from './live.controller';
import { LiveService } from './live.service';

@Module({ controllers: [LiveController, StudentLiveController], providers: [LiveService] })
export class LiveModule {}
