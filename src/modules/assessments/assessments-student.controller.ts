import {
  Body,
  Controller,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAuthGuard } from '@common/guards/jwt-auth.guard';
import { CurrentUser } from '@common/decorators/current-user.decorator';
import type { StudentJwtPayload } from '@shared/interfaces/jwt-payload.interface';
import { AssessmentsService } from './assessments.service';
import { SubmitAssessmentDto } from './dto/assessment.dto';

@ApiTags('📝 Student Assessments')
@ApiBearerAuth('student-access-token')
@UseGuards(JwtAuthGuard)
@Controller('assessments')
export class AssessmentsStudentController {
  constructor(private readonly assessmentsService: AssessmentsService) {}

  @Get()
  @ApiOperation({ summary: 'List published 12-question assessments for logged-in user' })
  findAll(@CurrentUser() user: StudentJwtPayload) {
    return this.assessmentsService.findPublishedForStudent(user.sub);
  }

  @Get('attempts/my')
  @ApiOperation({ summary: 'List logged-in user assessment attempts' })
  getMyAttempts(@CurrentUser() user: StudentJwtPayload) {
    return this.assessmentsService.getMyAttemptsStudent(user.sub);
  }

  @Get('attempts/:attemptId')
  @ApiOperation({ summary: 'Get logged-in user assessment attempt result' })
  getAttemptResult(
    @Param('attemptId') attemptId: string,
    @CurrentUser() user: StudentJwtPayload,
  ) {
    return this.assessmentsService.getAttemptResultStudent(attemptId, user.sub);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get assessment questions (without correct answers) for taking' })
  getOne(@Param('id') id: string, @CurrentUser() user: StudentJwtPayload) {
    return this.assessmentsService.getAssessmentForStudent(id, user.sub);
  }

  @Post(':id/submit')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Submit 12 MCQ answers, grade on backend, and email result' })
  submit(
    @Param('id') id: string,
    @Body() dto: SubmitAssessmentDto,
    @CurrentUser() user: StudentJwtPayload,
  ) {
    return this.assessmentsService.submitAssessmentForStudent(
      id,
      user.sub,
      user.email,
      dto,
    );
  }
}
