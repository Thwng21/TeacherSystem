import { MiddlewareConsumer, Module, NestModule } from '@nestjs/common';
import { APP_FILTER, APP_GUARD } from '@nestjs/core';
import { AcademicYearsModule } from './academic-years/academic-years.module';
import { AdminModule } from './admin/admin.module';
import { AuditModule } from './audit/audit.module';
import { BackupModule } from './backup/backup.module';
import { AuthModule } from './auth/auth.module';
import { ClassesModule } from './classes/classes.module';
import { CommonModule } from './common/common.module';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { JwtAuthGuard } from './common/guards/jwt-auth.guard';
import { RolesGuard } from './common/guards/roles.guard';
import { RequestContextMiddleware } from './common/middleware/request-context.middleware';
import { AppConfigModule } from './config/config.module';
import { DashboardModule } from './dashboard/dashboard.module';
import { GamesModule } from './games/games.module';
import { LiveModule } from './live/live.module';
import { TimetableModule } from './timetable/timetable.module';
import { AttendanceModule } from './attendance/attendance.module';
import { CurriculumModule } from './curriculum/curriculum.module';
import { LessonPlansModule } from './lesson-plans/lesson-plans.module';
import { AssignmentsModule } from './assignments/assignments.module';
import { FilesModule } from './files/files.module';
import { PracticeModule } from './practice/practice.module';
import { QuestionBankModule } from './question-bank/question-bank.module';
import { ClassroomModule } from './classroom/classroom.module';
import { ConductModule } from './conduct/conduct.module';
import { JournalModule } from './journal/journal.module';
import { OfficeModule } from './office/office.module';
import { ParentsModule } from './parents/parents.module';
import { PushModule } from './push/push.module';
import { SeatingModule } from './seating/seating.module';
import { SharedItemsModule } from './shared-items/shared-items.module';
import { LibraryModule } from './library/library.module';
import { OralCheckModule } from './oral-check/oral-check.module';
import { NotificationsModule } from './notifications/notifications.module';
import { AnalyticsModule } from './analytics/analytics.module';
import { AiModule } from './ai/ai.module';
import { HealthController } from './health/health.controller';
import { PrismaModule } from './prisma/prisma.module';
import { SchoolsModule } from './schools/schools.module';
import { StudentsModule } from './students/students.module';
import { TeachersModule } from './teachers/teachers.module';
import { UsersModule } from './users/users.module';

@Module({
  imports: [
    AppConfigModule,
    PrismaModule,
    CommonModule,
    AuditModule,
    AuthModule,
    UsersModule,
    SchoolsModule,
    AcademicYearsModule,
    TeachersModule,
    StudentsModule,
    ClassesModule,
    OfficeModule,
    DashboardModule,
    AdminModule,
    BackupModule,
    TimetableModule,
    GamesModule,
    LiveModule,
    AttendanceModule,
    CurriculumModule,
    LessonPlansModule,
    FilesModule,
    PushModule,
    JournalModule,
    SeatingModule,
    ClassroomModule,
    ConductModule,
    ParentsModule,
    SharedItemsModule,
    AssignmentsModule,
    PracticeModule,
    QuestionBankModule,
    LibraryModule,
    OralCheckModule,
    NotificationsModule,
    AnalyticsModule,
    AiModule,
  ],
  controllers: [HealthController],
  providers: [
    // Thứ tự quan trọng: giới hạn tần suất → xác thực → phân quyền vai trò
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
    { provide: APP_FILTER, useClass: AllExceptionsFilter },
  ],
})
export class AppModule implements NestModule {
  configure(consumer: MiddlewareConsumer): void {
    consumer.apply(RequestContextMiddleware).forRoutes('{*splat}');
  }
}
