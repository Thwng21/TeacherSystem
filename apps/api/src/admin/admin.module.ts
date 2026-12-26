import { Module } from '@nestjs/common';
import { AuthModule } from '../auth/auth.module';
import { AdminController } from './admin.controller';
import { AdminPasswordsController, AdminPasswordsService } from './admin-passwords';
import { AdminService } from './admin.service';
import { MaintenanceService } from './maintenance.service';

@Module({ imports: [AuthModule], controllers: [AdminController, AdminPasswordsController], providers: [AdminService, AdminPasswordsService, MaintenanceService] })
export class AdminModule {}
