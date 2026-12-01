import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  Patch,
  Post,
  Put,
  Query,
  UseGuards,
} from '@nestjs/common';
import { ApiBearerAuth, ApiOperation, ApiTags } from '@nestjs/swagger';
import { JwtAdminGuard } from '@common/guards/jwt-admin.guard';
import { RolesGuard } from '@common/guards/roles.guard';
import { Roles } from '@common/decorators/roles.decorator';
import { CurrentAdmin } from '@common/decorators/current-admin.decorator';
import { Admin } from '@modules/admins/entities/admin.entity';
import { AdminRole } from '@shared/enums/user-status.enum';
import { AssessmentsService } from './assessments.service';
import {
  CreateAssessmentDto,
  PublishAssessmentDto,
  UpdateAssessmentDto,
  UpsertAssessmentQuestionDto,
} from './dto/assessment.dto';

@ApiTags('📝 Admin Assessments')
@ApiBearerAuth('admin-access-token')
@UseGuards(JwtAdminGuard, RolesGuard)
@Roles(AdminRole.SUPER_ADMIN, AdminRole.ADMIN)
@Controller('admin/assessments')
export class AssessmentsAdminController {
  constructor(private readonly assessmentsService: AssessmentsService) {}

  @Get()
  @ApiOperation({ summary: 'List all assessments (Admin)' })
  findAll() {
    return this.assessmentsService.findAllAdmin();
  }

  @Get('attempts/all')
  @ApiOperation({ summary: 'List recent assessment attempts across all assessments' })
  getAllAttempts(@Query('limit') limit?: string) {
    const parsedLimit = limit ? Math.min(Math.max(Number(limit) || 50, 1), 200) : 50;
    return this.assessmentsService.getAllAttemptsAdmin(parsedLimit);
  }

  @Get('attempts/:attemptId')
  @ApiOperation({ summary: 'Get detailed attempt answers and result (Admin)' })
  getAttemptDetail(@Param('attemptId') attemptId: string) {
    return this.assessmentsService.getAttemptDetailAdmin(attemptId);
  }

  @Get(':id')
  @ApiOperation({ summary: 'Get assessment details with all 12 questions (Admin)' })
  findOne(@Param('id') id: string) {
    return this.assessmentsService.findOneAdmin(id);
  }

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Create a new assessment' })
  create(@Body() dto: CreateAssessmentDto, @CurrentAdmin() admin: Admin) {
    return this.assessmentsService.createAdmin(dto, admin.id);
  }

  @Put(':id')
  @ApiOperation({ summary: 'Update assessment details or questions' })
  update(@Param('id') id: string, @Body() dto: UpdateAssessmentDto) {
    return this.assessmentsService.updateAdmin(id, dto);
  }

  @Post(':id/questions')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Add an MCQ question to an assessment (max 12)' })
  addQuestion(
    @Param('id') id: string,
    @Body() dto: UpsertAssessmentQuestionDto,
  ) {
    return this.assessmentsService.addQuestionAdmin(id, dto);
  }

  @Put(':id/questions/:questionId')
  @ApiOperation({ summary: 'Edit an existing MCQ question' })
  updateQuestion(
    @Param('id') id: string,
    @Param('questionId') questionId: string,
    @Body() dto: UpsertAssessmentQuestionDto,
  ) {
    return this.assessmentsService.updateQuestionAdmin(id, questionId, dto);
  }

  @Delete(':id/questions/:questionId')
  @ApiOperation({ summary: 'Delete an MCQ question from an assessment' })
  deleteQuestion(
    @Param('id') id: string,
    @Param('questionId') questionId: string,
  ) {
    return this.assessmentsService.deleteQuestionAdmin(id, questionId);
  }

  @Patch(':id/publish')
  @ApiOperation({ summary: 'Publish or unpublish an assessment (requires 12 questions to publish)' })
  setPublishStatus(
    @Param('id') id: string,
    @Body() dto: PublishAssessmentDto,
  ) {
    return this.assessmentsService.setPublishStatusAdmin(id, dto.isPublished);
  }

  @Get(':id/attempts')
  @ApiOperation({ summary: 'View all participants and results for an assessment' })
  getAttempts(@Param('id') id: string) {
    return this.assessmentsService.getAttemptsByAssessmentAdmin(id);
  }

  @Delete(':id')
  @ApiOperation({ summary: 'Soft delete an assessment' })
  remove(@Param('id') id: string) {
    return this.assessmentsService.deleteAdmin(id);
  }
}
