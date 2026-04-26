import { z } from 'zod';

const kebabCaseId = /^[a-z0-9-]+$/;
export const eventOpsActionIds = ['assign-shift', 'adjust-runbook', 'flag-event-risk'] as const;

const EventOpsActionSchema = z
  .object({
    id: z.enum(eventOpsActionIds),
    label: z.string().min(1),
  })
  .strict();

const RunbookItemSchema = z
  .object({
    id: z.string().regex(kebabCaseId),
    title: z.string().min(1),
    phase: z.string().min(1),
    owner: z.string().min(1),
    riskLevel: z.enum(['critical', 'high', 'medium', 'low']),
    timing: z.string().min(1),
    summary: z.string().min(1),
    dependencies: z.array(z.string().min(1)).min(2).max(4),
    risks: z.array(z.string().min(1)).min(1).max(3),
    dayOfAdjustment: z.string().min(1),
  })
  .strict();

export const EventOpsUiIntentSchema = z
  .object({
    title: z.string().min(1),
    summary: z.string().min(1),
    event: z
      .object({
        name: z.string().min(1),
        venue: z.string().min(1),
        dateWindow: z.string().min(1),
        audience: z.string().min(1),
        operatingGoal: z.string().min(1),
      })
      .strict(),
    readinessCriteria: z.array(z.string().min(1)).min(3).max(5),
    runbookItems: z.array(RunbookItemSchema).min(2).max(5),
    primaryActions: z.array(EventOpsActionSchema).min(1).max(3),
  })
  .strict();

export type EventOpsUiIntent = z.infer<typeof EventOpsUiIntentSchema>;

export const eventOpsUiIntentJsonSchema = {
  type: 'object',
  properties: {
    title: { type: 'string' },
    summary: { type: 'string' },
    event: {
      type: 'object',
      properties: {
        name: { type: 'string' },
        venue: { type: 'string' },
        dateWindow: { type: 'string' },
        audience: { type: 'string' },
        operatingGoal: { type: 'string' },
      },
      required: ['name', 'venue', 'dateWindow', 'audience', 'operatingGoal'],
      additionalProperties: false,
    },
    readinessCriteria: { type: 'array', minItems: 3, maxItems: 5, items: { type: 'string' } },
    runbookItems: {
      type: 'array',
      minItems: 2,
      maxItems: 5,
      items: {
        type: 'object',
        properties: {
          id: { type: 'string', pattern: '^[a-z0-9-]+$' },
          title: { type: 'string' },
          phase: { type: 'string' },
          owner: { type: 'string' },
          riskLevel: { type: 'string', enum: ['critical', 'high', 'medium', 'low'] },
          timing: { type: 'string' },
          summary: { type: 'string' },
          dependencies: { type: 'array', minItems: 2, maxItems: 4, items: { type: 'string' } },
          risks: { type: 'array', minItems: 1, maxItems: 3, items: { type: 'string' } },
          dayOfAdjustment: { type: 'string' },
        },
        required: ['id', 'title', 'phase', 'owner', 'riskLevel', 'timing', 'summary', 'dependencies', 'risks', 'dayOfAdjustment'],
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
          id: { type: 'string', enum: eventOpsActionIds },
          label: { type: 'string' },
        },
        required: ['id', 'label'],
        additionalProperties: false,
      },
    },
  },
  required: ['title', 'summary', 'event', 'readinessCriteria', 'runbookItems', 'primaryActions'],
  additionalProperties: false,
} as const;

export function parseEventOpsUiIntent(value: unknown): EventOpsUiIntent {
  return EventOpsUiIntentSchema.parse(value);
}
