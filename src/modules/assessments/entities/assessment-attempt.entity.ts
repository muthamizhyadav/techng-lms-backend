import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { generateUuid } from '@common/utils/uuid.util';
import type { McqOptionKey } from './assessment.entity';

export type AssessmentAttemptDocument = HydratedDocument<AssessmentAttempt>;

@Schema({ _id: false })
export class AttemptQuestionResponse {
  @Prop({ required: true })
  questionId: string;

  @Prop({ required: true, min: 1, max: 12 })
  questionOrder: number;

  @Prop({ required: true })
  questionText: string;

  @Prop({ type: String, enum: ['A', 'B', 'C', 'D', null], default: null })
  selectedOption: McqOptionKey | null;

  @Prop({ required: true, enum: ['A', 'B', 'C', 'D'] })
  correctOption: McqOptionKey;

  @Prop({ required: true, default: false })
  isCorrect: boolean;
}

export const AttemptQuestionResponseSchema = SchemaFactory.createForClass(
  AttemptQuestionResponse,
);

@Schema({
  _id: false,
  timestamps: true,
  collection: 'assessment_attempts',
  toJSON: {
    virtuals: true,
    versionKey: false,
    transform: (_doc, ret: Record<string, unknown>) => {
      ret.id = ret._id;
      delete ret._id;
      return ret;
    },
  },
  toObject: {
    virtuals: true,
    versionKey: false,
  },
})
export class AssessmentAttempt {
  @Prop({ type: String, default: generateUuid, unique: true })
  _id: string;

  id: string;

  @Prop({ required: true, index: true })
  assessmentId: string;

  @Prop({ required: true, trim: true })
  assessmentTitle: string;

  @Prop({ required: true, index: true })
  userId: string;

  @Prop({ required: true, lowercase: true, trim: true })
  userEmail: string;

  @Prop({ required: true, trim: true })
  userName: string;

  @Prop({ type: [AttemptQuestionResponseSchema], default: [] })
  responses: AttemptQuestionResponse[];

  @Prop({ required: true, default: 12 })
  totalQuestions: number;

  @Prop({ required: true, default: 0 })
  correctCount: number;

  @Prop({ required: true, default: 0 })
  incorrectCount: number;

  @Prop({ required: true, default: 0 })
  unansweredCount: number;

  @Prop({ required: true, default: 0 })
  marksObtained: number;

  @Prop({ required: true, default: 12 })
  maxMarks: number;

  @Prop({ required: true, default: 0 })
  percentage: number;

  @Prop({ required: true, default: 60 })
  passingScore: number;

  @Prop({ required: true, default: false })
  passed: boolean;

  @Prop({ required: true, enum: ['passed', 'failed'], default: 'failed' })
  status: 'passed' | 'failed';

  @Prop({ type: Boolean, default: false })
  emailSent: boolean;

  @Prop({ type: Date, default: null })
  emailSentAt?: Date | null;

  @Prop({ type: String, default: null })
  emailError?: string | null;

  @Prop({ type: Date, default: () => new Date(), index: true })
  submittedAt: Date;

  createdAt?: Date;
  updatedAt?: Date;
}

export const AssessmentAttemptSchema =
  SchemaFactory.createForClass(AssessmentAttempt);

AssessmentAttemptSchema.index({ assessmentId: 1, userId: 1, submittedAt: -1 });
AssessmentAttemptSchema.index({ userId: 1, submittedAt: -1 });
