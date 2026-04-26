import { z } from 'zod';

const kebabCaseId = /^[a-z0-9-]+$/;

const CandidateReviewActionSchema = z
  .object({
    id: z.enum(['advance-candidate', 'schedule-panel', 'request-more-signal']),
    label: z.string().min(1),
  })
  .strict();

const CandidateSchema = z
  .object({
    id: z.string().regex(kebabCaseId),
    name: z.string().min(1),
    currentRole: z.string().min(1),
    experience: z.string().min(1),
    summary: z.string().min(1),
    strengths: z.array(z.string().min(1)).min(2).max(4),
    concerns: z.array(z.string().min(1)).min(1).max(3),
    recommendation: z.string().min(1),
    interviewFocus: z.array(z.string().min(1)).min(2).max(4),
  })
  .strict();

export const CandidateReviewUiIntentSchema = z
  .object({
    title: z.string().min(1),
    role: z
      .object({
        title: z.string().min(1),
        team: z.string().min(1),
        level: z.string().min(1),
        location: z.string().min(1),
        hiringGoal: z.string().min(1),
      })
      .strict(),
    reviewCriteria: z.array(z.string().min(1)).min(3).max(5),
    candidates: z.array(CandidateSchema).min(2).max(4),
    primaryActions: z.array(CandidateReviewActionSchema).min(1).max(3),
  })
  .strict();

export type CandidateReviewUiIntent = z.infer<typeof CandidateReviewUiIntentSchema>;

export const candidateReviewUiIntentJsonSchema = {
  type: 'object',
  properties: {
    title: { type: 'string' },
    role: {
      type: 'object',
      properties: {
        title: { type: 'string' },
        team: { type: 'string' },
        level: { type: 'string' },
        location: { type: 'string' },
        hiringGoal: { type: 'string' },
      },
      required: ['title', 'team', 'level', 'location', 'hiringGoal'],
      additionalProperties: false,
    },
    reviewCriteria: {
      type: 'array',
      minItems: 3,
      maxItems: 5,
      items: { type: 'string' },
    },
    candidates: {
      type: 'array',
      minItems: 2,
      maxItems: 4,
      items: {
        type: 'object',
        properties: {
          id: { type: 'string', pattern: '^[a-z0-9-]+$' },
          name: { type: 'string' },
          currentRole: { type: 'string' },
          experience: { type: 'string' },
          summary: { type: 'string' },
          strengths: {
            type: 'array',
            minItems: 2,
            maxItems: 4,
            items: { type: 'string' },
          },
          concerns: {
            type: 'array',
            minItems: 1,
            maxItems: 3,
            items: { type: 'string' },
          },
          recommendation: { type: 'string' },
          interviewFocus: {
            type: 'array',
            minItems: 2,
            maxItems: 4,
            items: { type: 'string' },
          },
        },
        required: [
          'id',
          'name',
          'currentRole',
          'experience',
          'summary',
          'strengths',
          'concerns',
          'recommendation',
          'interviewFocus',
        ],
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
          id: {
            type: 'string',
            enum: ['advance-candidate', 'schedule-panel', 'request-more-signal'],
          },
          label: { type: 'string' },
        },
        required: ['id', 'label'],
        additionalProperties: false,
      },
    },
  },
  required: ['title', 'role', 'reviewCriteria', 'candidates', 'primaryActions'],
  additionalProperties: false,
} as const;

export function parseCandidateReviewUiIntent(value: unknown): CandidateReviewUiIntent {
  return CandidateReviewUiIntentSchema.parse(value);
}
