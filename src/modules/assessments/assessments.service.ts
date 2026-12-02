import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model } from 'mongoose';
import {
  Assessment,
  AssessmentDocument,
  AssessmentQuestion,
} from './entities/assessment.entity';
import {
  AssessmentAttempt,
  AssessmentAttemptDocument,
  AttemptQuestionResponse,
} from './entities/assessment-attempt.entity';
import { User, UserDocument } from '@modules/users/entities/user.entity';
import { MailService } from '@modules/mail/mail.service';
import { generateUuid } from '@common/utils/uuid.util';
import {
  CreateAssessmentDto,
  SubmitAssessmentDto,
  UpdateAssessmentDto,
  UpsertAssessmentQuestionDto,
} from './dto/assessment.dto';

const REQUIRED_QUESTION_COUNT = 12;

@Injectable()
export class AssessmentsService {
  constructor(
    @InjectModel(Assessment.name)
    private readonly assessmentModel: Model<AssessmentDocument>,
    @InjectModel(AssessmentAttempt.name)
    private readonly attemptModel: Model<AssessmentAttemptDocument>,
    @InjectModel(User.name)
    private readonly userModel: Model<UserDocument>,
    private readonly mailService: MailService,
  ) {}

  private normalizeQuestions(
    questions: UpsertAssessmentQuestionDto[] = [],
  ): AssessmentQuestion[] {
    if (questions.length > REQUIRED_QUESTION_COUNT) {
      throw new BadRequestException(
        `An assessment can contain at most ${REQUIRED_QUESTION_COUNT} questions.`,
      );
    }
    return questions.map((q, idx) => ({
      _id: q._id || q.id || generateUuid(),
      order: idx + 1,
      questionText: q.questionText.trim(),
      options: {
        A: q.options.A.trim(),
        B: q.options.B.trim(),
        C: q.options.C.trim(),
        D: q.options.D.trim(),
      },
      correctOption: q.correctOption,
    }));
  }

  private validateReadyToPublish(assessment: AssessmentDocument): void {
    if (
      !assessment.questions ||
      assessment.questions.length !== REQUIRED_QUESTION_COUNT
    ) {
      throw new BadRequestException(
        `Cannot publish assessment. Exactly ${REQUIRED_QUESTION_COUNT} MCQ questions are required (currently ${assessment.questions?.length || 0}/${REQUIRED_QUESTION_COUNT}).`,
      );
    }

    for (let i = 0; i < assessment.questions.length; i++) {
      const q = assessment.questions[i];
      if (!q.questionText?.trim()) {
        throw new BadRequestException(`Question ${i + 1} is missing text.`);
      }
      if (
        !q.options?.A?.trim() ||
        !q.options?.B?.trim() ||
        !q.options?.C?.trim() ||
        !q.options?.D?.trim()
      ) {
        throw new BadRequestException(
          `Question ${i + 1} must have all 4 options (A, B, C, D).`,
        );
      }
      if (!['A', 'B', 'C', 'D'].includes(q.correctOption)) {
        throw new BadRequestException(
          `Question ${i + 1} must have a valid correct answer (A, B, C, or D).`,
        );
      }
    }
  }

  // =========================================================================
  // ADMIN METHODS
  // =========================================================================

  async findAllAdmin() {
    const assessments = await this.assessmentModel
      .find({ deletedAt: null })
      .sort({ createdAt: -1 })
      .lean();

    const assessmentIds = assessments.map((a) => a._id);
    const attemptStats = await this.attemptModel.aggregate([
      { $match: { assessmentId: { $in: assessmentIds } } },
      {
        $group: {
          _id: '$assessmentId',
          attemptCount: { $sum: 1 },
          passedCount: {
            $sum: { $cond: [{ $eq: ['$passed', true] }, 1, 0] },
          },
          avgPercentage: { $avg: '$percentage' },
        },
      },
    ]);

    const statsMap = new Map<
      string,
      { attemptCount: number; passedCount: number; avgPercentage: number }
    >();
    attemptStats.forEach((s) => {
      statsMap.set(s._id, {
        attemptCount: s.attemptCount || 0,
        passedCount: s.passedCount || 0,
        avgPercentage: Math.round((s.avgPercentage || 0) * 10) / 10,
      });
    });

    return assessments.map((a) => {
      const stats = statsMap.get(a._id) || {
        attemptCount: 0,
        passedCount: 0,
        avgPercentage: 0,
      };
      return {
        ...a,
        id: a._id,
        questionCount: a.questions?.length || 0,
        ...stats,
      };
    });
  }

  async findOneAdmin(id: string) {
    const assessment = await this.assessmentModel
      .findOne({ _id: id, deletedAt: null })
      .lean();
    if (!assessment) {
      throw new NotFoundException('Assessment not found.');
    }
    return {
      ...assessment,
      id: assessment._id,
      questions: (assessment.questions || []).map((q, idx) => ({
        ...q,
        id: q._id,
        order: q.order || idx + 1,
      })),
    };
  }

  async createAdmin(dto: CreateAssessmentDto, adminId: string) {
    const questions = dto.questions
      ? this.normalizeQuestions(dto.questions)
      : [];

    const created = await this.assessmentModel.create({
      _id: generateUuid(),
      title: dto.title.trim(),
      description: (dto.description || '').trim(),
      instructions:
        dto.instructions?.trim() ||
        'Read each of the 12 multiple-choice questions carefully and select one option (A, B, C, or D). Review your answers before final submission.',
      passingScore: dto.passingScore ?? 60,
      totalQuestions: REQUIRED_QUESTION_COUNT,
      maxMarks: REQUIRED_QUESTION_COUNT,
      timeLimitMinutes: dto.timeLimitMinutes ?? 0,
      allowMultipleAttempts: dto.allowMultipleAttempts ?? false,
      isPublished: false,
      questions,
      createdByAdminId: adminId,
    });

    return this.findOneAdmin(created._id);
  }

  async updateAdmin(id: string, dto: UpdateAssessmentDto) {
    const assessment = await this.assessmentModel.findOne({
      _id: id,
      deletedAt: null,
    });
    if (!assessment) {
      throw new NotFoundException('Assessment not found.');
    }

    if (dto.title !== undefined) assessment.title = dto.title.trim();
    if (dto.description !== undefined)
      assessment.description = dto.description.trim();
    if (dto.instructions !== undefined)
      assessment.instructions = dto.instructions.trim();
    if (dto.passingScore !== undefined)
      assessment.passingScore = dto.passingScore;
    if (dto.timeLimitMinutes !== undefined)
      assessment.timeLimitMinutes = dto.timeLimitMinutes;
    if (dto.allowMultipleAttempts !== undefined)
      assessment.allowMultipleAttempts = dto.allowMultipleAttempts;
    if (dto.questions !== undefined) {
      assessment.questions = this.normalizeQuestions(dto.questions);
      if (assessment.questions.length !== REQUIRED_QUESTION_COUNT) {
        assessment.isPublished = false;
      }
    }

    await assessment.save();
    return this.findOneAdmin(id);
  }

  async addQuestionAdmin(id: string, dto: UpsertAssessmentQuestionDto) {
    const assessment = await this.assessmentModel.findOne({
      _id: id,
      deletedAt: null,
    });
    if (!assessment) {
      throw new NotFoundException('Assessment not found.');
    }

    if ((assessment.questions?.length || 0) >= REQUIRED_QUESTION_COUNT) {
      throw new BadRequestException(
        `This assessment already has ${REQUIRED_QUESTION_COUNT} questions. Edit or delete an existing question instead.`,
      );
    }

    const newQuestion: AssessmentQuestion = {
      _id: generateUuid(),
      order: (assessment.questions?.length || 0) + 1,
      questionText: dto.questionText.trim(),
      options: {
        A: dto.options.A.trim(),
        B: dto.options.B.trim(),
        C: dto.options.C.trim(),
        D: dto.options.D.trim(),
      },
      correctOption: dto.correctOption,
    };

    assessment.questions.push(newQuestion);
    assessment.questions.forEach((q, idx) => {
      q.order = idx + 1;
    });

    await assessment.save();
    return this.findOneAdmin(id);
  }

  async updateQuestionAdmin(
    id: string,
    questionId: string,
    dto: UpsertAssessmentQuestionDto,
  ) {
    const assessment = await this.assessmentModel.findOne({
      _id: id,
      deletedAt: null,
    });
    if (!assessment) {
      throw new NotFoundException('Assessment not found.');
    }

    const idx = assessment.questions.findIndex(
      (q) => q._id === questionId || String(q._id) === questionId,
    );
    if (idx === -1) {
      throw new NotFoundException('Question not found in this assessment.');
    }

    assessment.questions[idx].questionText = dto.questionText.trim();
    assessment.questions[idx].options = {
      A: dto.options.A.trim(),
      B: dto.options.B.trim(),
      C: dto.options.C.trim(),
      D: dto.options.D.trim(),
    };
    assessment.questions[idx].correctOption = dto.correctOption;

    await assessment.save();
    return this.findOneAdmin(id);
  }

  async deleteQuestionAdmin(id: string, questionId: string) {
    const assessment = await this.assessmentModel.findOne({
      _id: id,
      deletedAt: null,
    });
    if (!assessment) {
      throw new NotFoundException('Assessment not found.');
    }

    const beforeLen = assessment.questions.length;
    assessment.questions = assessment.questions.filter(
      (q) => q._id !== questionId && String(q._id) !== questionId,
    );

    if (assessment.questions.length === beforeLen) {
      throw new NotFoundException('Question not found in this assessment.');
    }

    assessment.questions.forEach((q, idx) => {
      q.order = idx + 1;
    });

    if (assessment.questions.length !== REQUIRED_QUESTION_COUNT) {
      assessment.isPublished = false;
    }

    await assessment.save();
    return this.findOneAdmin(id);
  }

  async setPublishStatusAdmin(id: string, isPublished: boolean) {
    const assessment = await this.assessmentModel.findOne({
      _id: id,
      deletedAt: null,
    });
    if (!assessment) {
      throw new NotFoundException('Assessment not found.');
    }

    if (isPublished) {
      this.validateReadyToPublish(assessment);
    }

    assessment.isPublished = isPublished;
    await assessment.save();
    return this.findOneAdmin(id);
  }

  async deleteAdmin(id: string) {
    const assessment = await this.assessmentModel.findOne({
      _id: id,
      deletedAt: null,
    });
    if (!assessment) {
      throw new NotFoundException('Assessment not found.');
    }

    assessment.deletedAt = new Date();
    assessment.isPublished = false;
    await assessment.save();
    return { deleted: true, id };
  }

  async getAttemptsByAssessmentAdmin(assessmentId: string) {
    const assessment = await this.assessmentModel
      .findOne({ _id: assessmentId, deletedAt: null })
      .lean();
    if (!assessment) {
      throw new NotFoundException('Assessment not found.');
    }

    const attempts = await this.attemptModel
      .find({ assessmentId })
      .sort({ submittedAt: -1 })
      .lean();

    return {
      assessment: {
        id: assessment._id,
        title: assessment.title,
        passingScore: assessment.passingScore,
        totalQuestions: assessment.totalQuestions,
        maxMarks: assessment.maxMarks,
      },
      attempts: attempts.map((att) => ({ ...att, id: att._id })),
    };
  }

  async getAllAttemptsAdmin(limit = 50) {
    const attempts = await this.attemptModel
      .find({})
      .sort({ submittedAt: -1 })
      .limit(limit)
      .lean();
    return attempts.map((att) => ({ ...att, id: att._id }));
  }

  async getAttemptDetailAdmin(attemptId: string) {
    const attempt = await this.attemptModel.findOne({ _id: attemptId }).lean();
    if (!attempt) {
      throw new NotFoundException('Assessment attempt not found.');
    }
    return { ...attempt, id: attempt._id };
  }

  // =========================================================================
  // PUBLIC READ-ONLY METHODS (Published 12-MCQ metadata & questions without answers)
  // =========================================================================

  async findPublishedPublic() {
    const assessments = await this.assessmentModel
      .find({
        isPublished: true,
        deletedAt: null,
        'questions.11': { $exists: true },
      })
      .sort({ createdAt: -1 })
      .lean();

    return assessments.map((a) => ({
      id: a._id,
      title: a.title,
      description: a.description,
      instructions: a.instructions,
      passingScore: a.passingScore,
      totalQuestions: REQUIRED_QUESTION_COUNT,
      maxMarks: REQUIRED_QUESTION_COUNT,
      timeLimitMinutes: a.timeLimitMinutes ?? 0,
      allowMultipleAttempts: a.allowMultipleAttempts,
      hasAttempted: false,
      attemptCount: 0,
      canAttempt: true,
      latestAttempt: null,
    }));
  }

  async getAssessmentForPublic(assessmentId: string) {
    const assessment = await this.assessmentModel
      .findOne({ _id: assessmentId, isPublished: true, deletedAt: null })
      .lean();

    if (!assessment) {
      throw new NotFoundException(
        'Published assessment not found or no longer available.',
      );
    }

    if (
      !assessment.questions ||
      assessment.questions.length !== REQUIRED_QUESTION_COUNT
    ) {
      throw new BadRequestException(
        'This assessment does not have all 12 questions configured.',
      );
    }

    const sanitizedQuestions = assessment.questions
      .slice()
      .sort((a, b) => a.order - b.order)
      .map((q, idx) => ({
        id: q._id,
        order: q.order || idx + 1,
        questionText: q.questionText,
        options: {
          A: q.options.A,
          B: q.options.B,
          C: q.options.C,
          D: q.options.D,
        },
      }));

    return {
      alreadySubmitted: false,
      attemptId: null,
      assessment: {
        id: assessment._id,
        title: assessment.title,
        description: assessment.description,
        instructions: assessment.instructions,
        passingScore: assessment.passingScore,
        totalQuestions: REQUIRED_QUESTION_COUNT,
        maxMarks: REQUIRED_QUESTION_COUNT,
        timeLimitMinutes: assessment.timeLimitMinutes ?? 0,
        allowMultipleAttempts: assessment.allowMultipleAttempts,
      },
      questions: sanitizedQuestions,
    };
  }

  // =========================================================================
  // STUDENT METHODS (MANDATORY AUTHENTICATION)
  // =========================================================================

  async findPublishedForStudent(userId: string) {
    const assessments = await this.assessmentModel
      .find({
        isPublished: true,
        deletedAt: null,
        'questions.11': { $exists: true },
      })
      .sort({ createdAt: -1 })
      .lean();

    const userAttempts = await this.attemptModel
      .find({ userId })
      .sort({ submittedAt: -1 })
      .lean();

    const attemptsByAssessment = new Map<string, AssessmentAttempt[]>();
    for (const att of userAttempts) {
      const list = attemptsByAssessment.get(att.assessmentId) || [];
      list.push(att as AssessmentAttempt);
      attemptsByAssessment.set(att.assessmentId, list);
    }

    return assessments.map((a) => {
      const attempts = attemptsByAssessment.get(a._id) || [];
      const latest = attempts[0] || null;
      const canAttempt = a.allowMultipleAttempts || attempts.length === 0;

      return {
        id: a._id,
        title: a.title,
        description: a.description,
        instructions: a.instructions,
        passingScore: a.passingScore,
        totalQuestions: REQUIRED_QUESTION_COUNT,
        maxMarks: REQUIRED_QUESTION_COUNT,
        timeLimitMinutes: a.timeLimitMinutes ?? 0,
        allowMultipleAttempts: a.allowMultipleAttempts,
        hasAttempted: attempts.length > 0,
        attemptCount: attempts.length,
        canAttempt,
        latestAttempt: latest
          ? {
              id: latest._id,
              marksObtained: latest.marksObtained,
              maxMarks: latest.maxMarks,
              percentage: latest.percentage,
              passed: latest.passed,
              status: latest.status,
              submittedAt: latest.submittedAt,
            }
          : null,
      };
    });
  }

  async getAssessmentForStudent(assessmentId: string, userId: string) {
    const assessment = await this.assessmentModel
      .findOne({ _id: assessmentId, isPublished: true, deletedAt: null })
      .lean();

    if (!assessment) {
      throw new NotFoundException(
        'Published assessment not found or no longer available.',
      );
    }

    if (
      !assessment.questions ||
      assessment.questions.length !== REQUIRED_QUESTION_COUNT
    ) {
      throw new BadRequestException(
        'This assessment does not have all 12 questions configured.',
      );
    }

    const existingAttempt = await this.attemptModel
      .findOne({ assessmentId, userId })
      .sort({ submittedAt: -1 })
      .lean();

    if (existingAttempt && !assessment.allowMultipleAttempts) {
      return {
        alreadySubmitted: true,
        attemptId: existingAttempt._id,
        assessment: {
          id: assessment._id,
          title: assessment.title,
          description: assessment.description,
          instructions: assessment.instructions,
          passingScore: assessment.passingScore,
          totalQuestions: REQUIRED_QUESTION_COUNT,
          maxMarks: REQUIRED_QUESTION_COUNT,
          timeLimitMinutes: assessment.timeLimitMinutes ?? 0,
          allowMultipleAttempts: assessment.allowMultipleAttempts,
        },
        questions: [],
      };
    }

    // IMPORTANT SECURITY: Strip correctOption before sending to frontend!
    const sanitizedQuestions = assessment.questions
      .slice()
      .sort((a, b) => a.order - b.order)
      .map((q, idx) => ({
        id: q._id,
        order: q.order || idx + 1,
        questionText: q.questionText,
        options: {
          A: q.options.A,
          B: q.options.B,
          C: q.options.C,
          D: q.options.D,
        },
      }));

    return {
      alreadySubmitted: false,
      attemptId: null,
      assessment: {
        id: assessment._id,
        title: assessment.title,
        description: assessment.description,
        instructions: assessment.instructions,
        passingScore: assessment.passingScore,
        totalQuestions: REQUIRED_QUESTION_COUNT,
        maxMarks: REQUIRED_QUESTION_COUNT,
        timeLimitMinutes: assessment.timeLimitMinutes ?? 0,
        allowMultipleAttempts: assessment.allowMultipleAttempts,
      },
      questions: sanitizedQuestions,
    };
  }

  async submitAssessmentForStudent(
    assessmentId: string,
    userId: string,
    userEmailFromToken: string,
    dto: SubmitAssessmentDto,
  ) {
    const assessment = await this.assessmentModel
      .findOne({ _id: assessmentId, isPublished: true, deletedAt: null })
      .lean();

    if (!assessment) {
      throw new NotFoundException(
        'Published assessment not found or no longer available.',
      );
    }

    if (
      !assessment.questions ||
      assessment.questions.length !== REQUIRED_QUESTION_COUNT
    ) {
      throw new BadRequestException(
        'Assessment configuration is incomplete (12 questions required).',
      );
    }

    // Prevent duplicate submission if multiple attempts are not allowed
    if (!assessment.allowMultipleAttempts) {
      const existingAttempt = await this.attemptModel
        .findOne({ assessmentId, userId })
        .lean();
      if (existingAttempt) {
        throw new ConflictException({
          message:
            'You have already submitted this assessment. Multiple attempts are not allowed.',
          attemptId: existingAttempt._id,
        });
      }
    }

    // Fetch authoritative user info from database
    const user = await this.userModel.findOne({ _id: userId }).lean();
    const userEmail = user?.email || userEmailFromToken;
    const userName =
      user?.fullName ||
      [user?.firstName, user?.lastName].filter(Boolean).join(' ').trim() ||
      userEmail?.split('@')[0] ||
      'Student';

    // Map submitted answers by questionId
    const answerMap = new Map<string, 'A' | 'B' | 'C' | 'D' | null>();
    for (const ans of dto.answers || []) {
      if (ans.questionId) {
        answerMap.set(ans.questionId, ans.selectedOption ?? null);
      }
    }

    // Backend-only grading
    let correctCount = 0;
    let incorrectCount = 0;
    let unansweredCount = 0;

    const orderedQuestions = assessment.questions
      .slice()
      .sort((a, b) => a.order - b.order);

    const responses: AttemptQuestionResponse[] = orderedQuestions.map(
      (q, idx) => {
        const selected = answerMap.get(q._id) ?? null;
        const isUnanswered =
          selected === null || !['A', 'B', 'C', 'D'].includes(selected);
        const isCorrect = !isUnanswered && selected === q.correctOption;

        if (isUnanswered) {
          unansweredCount += 1;
        } else if (isCorrect) {
          correctCount += 1;
        } else {
          incorrectCount += 1;
        }

        return {
          questionId: q._id,
          questionOrder: q.order || idx + 1,
          questionText: q.questionText,
          selectedOption: isUnanswered ? null : selected,
          correctOption: q.correctOption,
          isCorrect,
        };
      },
    );

    const totalQuestions = REQUIRED_QUESTION_COUNT;
    const maxMarks = REQUIRED_QUESTION_COUNT;
    const marksObtained = correctCount;
    const percentage = Math.round((marksObtained / maxMarks) * 10000) / 100;
    const passed = percentage >= assessment.passingScore;
    const status: 'passed' | 'failed' = passed ? 'passed' : 'failed';
    const submittedAt = new Date();

    const attempt = await this.attemptModel.create({
      _id: generateUuid(),
      assessmentId: assessment._id,
      assessmentTitle: assessment.title,
      userId,
      userEmail,
      userName,
      responses,
      totalQuestions,
      correctCount,
      incorrectCount,
      unansweredCount,
      marksObtained,
      maxMarks,
      percentage,
      passingScore: assessment.passingScore,
      passed,
      status,
      emailSent: false,
      emailSentAt: null,
      emailError: null,
      submittedAt,
    });

    // Automatically send HTML result email via existing MailService
    let emailSent = false;
    let emailError: string | null = null;
    try {
      emailSent = await this.mailService.sendAssessmentResultEmail({
        to: userEmail,
        userName,
        assessmentTitle: assessment.title,
        totalQuestions,
        correctCount,
        incorrectCount,
        unansweredCount,
        marksObtained,
        maxMarks,
        percentage,
        passingScore: assessment.passingScore,
        passed,
        submittedAt,
      });
      if (!emailSent) {
        emailError = 'SMTP not configured or delivery returned false';
      }
    } catch (err) {
      emailError = (err as Error).message || 'Failed to send result email';
    }

    await this.attemptModel.updateOne(
      { _id: attempt._id },
      {
        $set: {
          emailSent,
          emailSentAt: emailSent ? new Date() : null,
          emailError,
        },
      },
    );

    return {
      id: attempt._id,
      assessmentId: assessment._id,
      assessmentTitle: assessment.title,
      userId,
      userName,
      userEmail,
      totalQuestions,
      correctCount,
      incorrectCount,
      unansweredCount,
      marksObtained,
      maxMarks,
      percentage,
      passingScore: assessment.passingScore,
      passed,
      status,
      emailSent,
      allowMultipleAttempts: assessment.allowMultipleAttempts,
      submittedAt,
    };
  }

  async getMyAttemptsStudent(userId: string) {
    const attempts = await this.attemptModel
      .find({ userId })
      .sort({ submittedAt: -1 })
      .lean();
    return attempts.map((att) => ({
      id: att._id,
      assessmentId: att.assessmentId,
      assessmentTitle: att.assessmentTitle,
      totalQuestions: att.totalQuestions,
      correctCount: att.correctCount,
      incorrectCount: att.incorrectCount,
      unansweredCount: att.unansweredCount,
      marksObtained: att.marksObtained,
      maxMarks: att.maxMarks,
      percentage: att.percentage,
      passingScore: att.passingScore,
      passed: att.passed,
      status: att.status,
      emailSent: att.emailSent,
      submittedAt: att.submittedAt,
    }));
  }

  async getAttemptResultStudent(attemptId: string, userId: string) {
    const attempt = await this.attemptModel.findOne({ _id: attemptId }).lean();
    if (!attempt) {
      throw new NotFoundException('Assessment result not found.');
    }

    // Security: Prevent unauthorized access to another user's assessment results
    if (attempt.userId !== userId) {
      throw new ForbiddenException(
        'You do not have permission to view this assessment result.',
      );
    }

    const assessment = await this.assessmentModel
      .findOne({ _id: attempt.assessmentId })
      .select('allowMultipleAttempts')
      .lean();

    return {
      id: attempt._id,
      assessmentId: attempt.assessmentId,
      assessmentTitle: attempt.assessmentTitle,
      userId: attempt.userId,
      userName: attempt.userName,
      userEmail: attempt.userEmail,
      totalQuestions: attempt.totalQuestions,
      correctCount: attempt.correctCount,
      incorrectCount: attempt.incorrectCount,
      unansweredCount: attempt.unansweredCount,
      marksObtained: attempt.marksObtained,
      maxMarks: attempt.maxMarks,
      percentage: attempt.percentage,
      passingScore: attempt.passingScore,
      passed: attempt.passed,
      status: attempt.status,
      emailSent: attempt.emailSent,
      emailSentAt: attempt.emailSentAt,
      allowMultipleAttempts: assessment?.allowMultipleAttempts ?? false,
      submittedAt: attempt.submittedAt,
    };
  }
}
