import { z } from 'zod';

const kebabCaseId = /^[a-z0-9-]+$/;
export const lessonPlanActionIds = ['adapt-difficulty', 'create-materials', 'plan-assessment'] as const;

const LessonPlanActionSchema = z
  .object({
    id: z.enum(lessonPlanActionIds),
    label: z.string().min(1),
  })
  .strict();

const LessonActivitySchema = z
  .object({
    id: z.string().regex(kebabCaseId),
    title: z.string().min(1),
    mode: z.enum(['warmup', 'instruction', 'practice', 'assessment', 'extension']),
    duration: z.string().min(1),
    summary: z.string().min(1),
    materials: z.array(z.string().min(1)).min(2).max(4),
    accessibilitySupports: z.array(z.string().min(1)).min(1).max(4),
    assessmentSignal: z.string().min(1),
    teacherMove: z.string().min(1),
    studentOutcome: z.string().min(1),
  })
  .strict();

export const LessonPlanUiIntentSchema = z
  .object({
    title: z.string().min(1),
    summary: z.string().min(1),
    classContext: z
      .object({
        subject: z.string().min(1),
        gradeBand: z.string().min(1),
        duration: z.string().min(1),
        learnerNeeds: z.string().min(1),
        learningGoal: z.string().min(1),
      })
      .strict(),
    successCriteria: z.array(z.string().min(1)).min(3).max(5),
    activities: z.array(LessonActivitySchema).min(2).max(5),
    primaryActions: z.array(LessonPlanActionSchema).min(1).max(3),
  })
  .strict();

export type LessonPlanUiIntent = z.infer<typeof LessonPlanUiIntentSchema>;

export const lessonPlanUiIntentJsonSchema = {
  type: 'object',
  properties: {
    title: { type: 'string' },
    summary: { type: 'string' },
    classContext: {
      type: 'object',
      properties: {
        subject: { type: 'string' },
        gradeBand: { type: 'string' },
        duration: { type: 'string' },
        learnerNeeds: { type: 'string' },
        learningGoal: { type: 'string' },
      },
      required: ['subject', 'gradeBand', 'duration', 'learnerNeeds', 'learningGoal'],
      additionalProperties: false,
    },
    successCriteria: { type: 'array', minItems: 3, maxItems: 5, items: { type: 'string' } },
    activities: {
      type: 'array',
      minItems: 2,
      maxItems: 5,
      items: {
        type: 'object',
        properties: {
          id: { type: 'string', pattern: '^[a-z0-9-]+$' },
          title: { type: 'string' },
          mode: { type: 'string', enum: ['warmup', 'instruction', 'practice', 'assessment', 'extension'] },
          duration: { type: 'string' },
          summary: { type: 'string' },
          materials: { type: 'array', minItems: 2, maxItems: 4, items: { type: 'string' } },
          accessibilitySupports: { type: 'array', minItems: 1, maxItems: 4, items: { type: 'string' } },
          assessmentSignal: { type: 'string' },
          teacherMove: { type: 'string' },
          studentOutcome: { type: 'string' },
        },
        required: ['id', 'title', 'mode', 'duration', 'summary', 'materials', 'accessibilitySupports', 'assessmentSignal', 'teacherMove', 'studentOutcome'],
        additionalProperties: false,
      },
    },
    primaryActions: {
      type: 'array',
      minItems: 1,
      maxItems: 3,
      items: {
        type: 'object',
        properties: {
          id: { type: 'string', enum: lessonPlanActionIds },
          label: { type: 'string' },
        },
        required: ['id', 'label'],
        additionalProperties: false,
      },
    },
  },
  required: ['title', 'summary', 'classContext', 'successCriteria', 'activities', 'primaryActions'],
  additionalProperties: false,
} as const;

export function parseLessonPlanUiIntent(value: unknown): LessonPlanUiIntent {
  return LessonPlanUiIntentSchema.parse(value);
}
