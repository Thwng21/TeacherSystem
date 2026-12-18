import { Module } from '@nestjs/common';
import { AdminController } from './admin.controller';
import { AdminService } from './admin.service';
import { MaintenanceService } from './maintenance.service';

@Module({ controllers: [AdminController], providers: [AdminService, MaintenanceService] })
export class AdminModule {}
