import { Controller, Get, Param } from '@nestjs/common';
import { ApiOperation, ApiTags } from '@nestjs/swagger';
import { AssessmentsService } from './assessments.service';

@ApiTags('📝 Public Assessments')
@Controller('public/assessments')
export class AssessmentsPublicController {
  constructor(private readonly assessmentsService: AssessmentsService) {}

  @Get()
  @ApiOperation({
    summary: 'List published 12-question assessments (publicly viewable)',
  })
  findAll() {
    return this.assessmentsService.findPublishedPublic();
  }

  @Get(':id')
  @ApiOperation({
    summary:
      'Get published assessment questions (without correct answers) for viewing/taking',
  })
  getOne(@Param('id') id: string) {
    return this.assessmentsService.getAssessmentForPublic(id);
  }
}
