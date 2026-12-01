import {
  IsString,
  IsOptional,
  IsNumber,
  IsBoolean,
  IsEnum,
  IsArray,
  ValidateNested,
  Min,
  Max,
  MinLength,
  MaxLength,
  ArrayMaxSize,
} from 'class-validator';
import { Type } from 'class-transformer';
import { ApiProperty, ApiPropertyOptional, PartialType } from '@nestjs/swagger';

export class McqOptionsDto {
  @ApiProperty({ example: 'HyperText Markup Language' })
  @IsString()
  @MinLength(1, { message: 'Option A is required' })
  @MaxLength(500)
  A: string;

  @ApiProperty({ example: 'HighText Machine Language' })
  @IsString()
  @MinLength(1, { message: 'Option B is required' })
  @MaxLength(500)
  B: string;

  @ApiProperty({ example: 'Hyperlink and Text Markup Language' })
  @IsString()
  @MinLength(1, { message: 'Option C is required' })
  @MaxLength(500)
  C: string;

  @ApiProperty({ example: 'Home Tool Markup Language' })
  @IsString()
  @MinLength(1, { message: 'Option D is required' })
  @MaxLength(500)
  D: string;
}

export class UpsertAssessmentQuestionDto {
  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  id?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  _id?: string;

  @ApiPropertyOptional({ example: 1 })
  @IsOptional()
  @IsNumber()
  @Min(1)
  @Max(12)
  order?: number;

  @ApiProperty({ example: 'What does HTML stand for?' })
  @IsString()
  @MinLength(3, { message: 'Question text must be at least 3 characters' })
  @MaxLength(2000)
  questionText: string;

  @ApiProperty({ type: McqOptionsDto })
  @ValidateNested()
  @Type(() => McqOptionsDto)
  options: McqOptionsDto;

  @ApiProperty({ enum: ['A', 'B', 'C', 'D'], example: 'A' })
  @IsEnum(['A', 'B', 'C', 'D'], {
    message: 'Correct option must be A, B, C, or D',
  })
  correctOption: 'A' | 'B' | 'C' | 'D';
}

export class CreateAssessmentDto {
  @ApiProperty({ example: 'Full Stack Web Development Assessment' })
  @IsString()
  @MinLength(3, { message: 'Title must be at least 3 characters' })
  @MaxLength(200)
  title: string;

  @ApiPropertyOptional({
    example: 'Evaluate your core HTML, CSS, JavaScript, and React knowledge.',
  })
  @IsOptional()
  @IsString()
  @MaxLength(2000)
  description?: string;

  @ApiPropertyOptional()
  @IsOptional()
  @IsString()
  @MaxLength(3000)
  instructions?: string;

  @ApiPropertyOptional({ example: 60, default: 60 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(100)
  passingScore?: number;

  @ApiPropertyOptional({ example: 15, default: 0 })
  @IsOptional()
  @IsNumber()
  @Min(0)
  @Max(300)
  timeLimitMinutes?: number;

  @ApiPropertyOptional({ example: false, default: false })
  @IsOptional()
  @IsBoolean()
  allowMultipleAttempts?: boolean;

  @ApiPropertyOptional({ type: [UpsertAssessmentQuestionDto] })
  @IsOptional()
  @IsArray()
  @ArrayMaxSize(12)
  @ValidateNested({ each: true })
  @Type(() => UpsertAssessmentQuestionDto)
  questions?: UpsertAssessmentQuestionDto[];
}

export class UpdateAssessmentDto extends PartialType(CreateAssessmentDto) {}

export class PublishAssessmentDto {
  @ApiProperty({ example: true })
  @IsBoolean()
  isPublished: boolean;
}

export class SubmitAnswerItemDto {
  @ApiProperty({ example: 'question-uuid' })
  @IsString()
  questionId: string;

  @ApiPropertyOptional({ enum: ['A', 'B', 'C', 'D'], nullable: true })
  @IsOptional()
  @IsEnum(['A', 'B', 'C', 'D'])
  selectedOption?: 'A' | 'B' | 'C' | 'D' | null;
}

export class SubmitAssessmentDto {
  @ApiProperty({ type: [SubmitAnswerItemDto] })
  @IsArray()
  @ArrayMaxSize(12)
  @ValidateNested({ each: true })
  @Type(() => SubmitAnswerItemDto)
  answers: SubmitAnswerItemDto[];
}
