import { Module } from '@nestjs/common';
import { AssignmentsModule } from '../assignments/assignments.module';
import { PracticeController, StudentPracticeController } from './practice.controller';
import { PracticeService } from './practice.service';

@Module({ imports: [AssignmentsModule], controllers: [PracticeController, StudentPracticeController], providers: [PracticeService] })
export class PracticeModule {}
