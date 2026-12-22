import { Module } from '@nestjs/common';
import { AssignmentsController, StudentAssignmentsController } from './assignments.controller';
import { AssignmentExtrasController, AssignmentExtrasService, StudentAssignmentExtrasController } from './assignment-extras';
import { AssignmentsService } from './assignments.service';

@Module({ controllers: [AssignmentsController, AssignmentExtrasController, StudentAssignmentsController, StudentAssignmentExtrasController], providers: [AssignmentsService, AssignmentExtrasService], exports: [AssignmentsService] })
export class AssignmentsModule {}
