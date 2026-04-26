import { z } from 'zod';

const kebabCaseId = /^[a-z0-9-]+$/;
export const homeProjectActionIds = ['revise-scope', 'build-materials-list', 'schedule-steps'] as const;

const HomeProjectActionSchema = z
  .object({
    id: z.enum(homeProjectActionIds),
    label: z.string().min(1),
  })
  .strict();

const HomeProjectTaskSchema = z
  .object({
    id: z.string().regex(kebabCaseId),
    title: z.string().min(1),
    phase: z.string().min(1),
    priority: z.enum(['critical', 'high', 'medium', 'low']),
    estimatedTime: z.string().min(1),
    summary: z.string().min(1),
    materials: z.array(z.string().min(1)).min(2).max(5),
    risks: z.array(z.string().min(1)).min(1).max(4),
    nextStep: z.string().min(1),
    ownerSuggestion: z.string().min(1),
  })
  .strict();

export const HomeProjectUiIntentSchema = z
  .object({
    title: z.string().min(1),
    summary: z.string().min(1),
    project: z
      .object({
        space: z.string().min(1),
        weekendWindow: z.string().min(1),
        budget: z.string().min(1),
        skillLevel: z.string().min(1),
        objective: z.string().min(1),
      })
      .strict(),
    planningCriteria: z.array(z.string().min(1)).min(3).max(5),
    tasks: z.array(HomeProjectTaskSchema).min(2).max(5),
    primaryActions: z.array(HomeProjectActionSchema).min(1).max(3),
  })
  .strict();

export type HomeProjectUiIntent = z.infer<typeof HomeProjectUiIntentSchema>;

export const homeProjectUiIntentJsonSchema = {
  type: 'object',
  properties: {
    title: { type: 'string' },
    summary: { type: 'string' },
    project: {
      type: 'object',
      properties: {
        space: { type: 'string' },
        weekendWindow: { type: 'string' },
        budget: { type: 'string' },
        skillLevel: { type: 'string' },
        objective: { type: 'string' },
      },
      required: ['space', 'weekendWindow', 'budget', 'skillLevel', 'objective'],
      additionalProperties: false,
    },
    planningCriteria: { type: 'array', minItems: 3, maxItems: 5, items: { type: 'string' } },
    tasks: {
      type: 'array',
      minItems: 2,
      maxItems: 5,
      items: {
        type: 'object',
        properties: {
          id: { type: 'string', pattern: '^[a-z0-9-]+$' },
          title: { type: 'string' },
          phase: { type: 'string' },
          priority: { type: 'string', enum: ['critical', 'high', 'medium', 'low'] },
          estimatedTime: { type: 'string' },
          summary: { type: 'string' },
          materials: { type: 'array', minItems: 2, maxItems: 5, items: { type: 'string' } },
          risks: { type: 'array', minItems: 1, maxItems: 4, items: { type: 'string' } },
          nextStep: { type: 'string' },
          ownerSuggestion: { type: 'string' },
        },
        required: ['id', 'title', 'phase', 'priority', 'estimatedTime', 'summary', 'materials', 'risks', 'nextStep', 'ownerSuggestion'],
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
          id: { type: 'string', enum: homeProjectActionIds },
          label: { type: 'string' },
        },
        required: ['id', 'label'],
        additionalProperties: false,
      },
    },
  },
  required: ['title', 'summary', 'project', 'planningCriteria', 'tasks', 'primaryActions'],
  additionalProperties: false,
} as const;

export function parseHomeProjectUiIntent(value: unknown): HomeProjectUiIntent {
  return HomeProjectUiIntentSchema.parse(value);
}
