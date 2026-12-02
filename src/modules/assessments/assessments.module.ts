import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import { Assessment, AssessmentSchema } from './entities/assessment.entity';
import {
  AssessmentAttempt,
  AssessmentAttemptSchema,
} from './entities/assessment-attempt.entity';
import { User, UserSchema } from '@modules/users/entities/user.entity';
import { MailModule } from '@modules/mail/mail.module';
import { AssessmentsService } from './assessments.service';
import { AssessmentsAdminController } from './assessments-admin.controller';
import { AssessmentsStudentController } from './assessments-student.controller';
import { AssessmentsPublicController } from './assessments-public.controller';

@Module({
  imports: [
    MongooseModule.forFeature([
      { name: Assessment.name, schema: AssessmentSchema },
      { name: AssessmentAttempt.name, schema: AssessmentAttemptSchema },
      { name: User.name, schema: UserSchema },
    ]),
    MailModule,
  ],
  controllers: [
    AssessmentsAdminController,
    AssessmentsStudentController,
    AssessmentsPublicController,
  ],
  providers: [AssessmentsService],
  exports: [AssessmentsService],
})
export class AssessmentsModule {}
