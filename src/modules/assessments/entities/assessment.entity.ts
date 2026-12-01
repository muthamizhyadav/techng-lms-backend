import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';
import { generateUuid } from '@common/utils/uuid.util';

export type AssessmentDocument = HydratedDocument<Assessment>;

export type McqOptionKey = 'A' | 'B' | 'C' | 'D';

@Schema({ _id: false })
export class AssessmentOptions {
  @Prop({ required: true, trim: true })
  A: string;

  @Prop({ required: true, trim: true })
  B: string;

  @Prop({ required: true, trim: true })
  C: string;

  @Prop({ required: true, trim: true })
  D: string;
}

export const AssessmentOptionsSchema =
  SchemaFactory.createForClass(AssessmentOptions);

@Schema({ _id: false })
export class AssessmentQuestion {
  @Prop({ type: String, default: generateUuid })
  _id: string;

  @Prop({ required: true, min: 1, max: 12 })
  order: number;

  @Prop({ required: true, trim: true })
  questionText: string;

  @Prop({ type: AssessmentOptionsSchema, required: true })
  options: AssessmentOptions;

  @Prop({ required: true, enum: ['A', 'B', 'C', 'D'] })
  correctOption: McqOptionKey;
}

export const AssessmentQuestionSchema =
  SchemaFactory.createForClass(AssessmentQuestion);

@Schema({
  _id: false,
  timestamps: true,
  collection: 'assessments',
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
export class Assessment {
  @Prop({ type: String, default: generateUuid, unique: true })
  _id: string;

  id: string;

  @Prop({ required: true, trim: true, maxlength: 200 })
  title: string;

  @Prop({ default: '', trim: true, maxlength: 2000 })
  description: string;

  @Prop({
    default:
      'Read each of the 12 multiple-choice questions carefully and select one option (A, B, C, or D). Review your answers before final submission.',
    trim: true,
    maxlength: 3000,
  })
  instructions: string;

  @Prop({ type: Number, default: 60, min: 0, max: 100 })
  passingScore: number;

  @Prop({ type: Number, default: 12 })
  totalQuestions: number;

  @Prop({ type: Number, default: 12 })
  maxMarks: number;

  @Prop({ type: Number, default: 0, min: 0, max: 300 })
  timeLimitMinutes: number;

  @Prop({ type: Boolean, default: false })
  allowMultipleAttempts: boolean;

  @Prop({ type: Boolean, default: false, index: true })
  isPublished: boolean;

  @Prop({ type: [AssessmentQuestionSchema], default: [] })
  questions: AssessmentQuestion[];

  @Prop({ type: String, default: null })
  createdByAdminId?: string | null;

  @Prop({ type: Date, default: null, index: true })
  deletedAt?: Date | null;

  createdAt?: Date;
  updatedAt?: Date;
}

export const AssessmentSchema = SchemaFactory.createForClass(Assessment);
AssessmentSchema.index({ isPublished: 1, deletedAt: 1, createdAt: -1 });
