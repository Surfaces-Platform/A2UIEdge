import { z } from 'zod';

const kebabCaseId = /^[a-z0-9-]+$/;

const IssueTriageActionSchema = z
  .object({
    id: z.enum(['assign-owner', 'prioritize-fix', 'request-more-info']),
    label: z.string().min(1),
  })
  .strict();

const IssueSchema = z
  .object({
    id: z.string().regex(kebabCaseId),
    title: z.string().min(1),
    severity: z.enum(['critical', 'high', 'medium', 'low']),
    area: z.string().min(1),
    customerImpact: z.string().min(1),
    summary: z.string().min(1),
    reproSteps: z.array(z.string().min(1)).min(2).max(4),
    evidence: z.array(z.string().min(1)).min(2).max(4),
    recommendation: z.string().min(1),
    ownerSuggestion: z.string().min(1),
  })
  .strict();

export const IssueTriageUiIntentSchema = z
  .object({
    title: z.string().min(1),
    summary: z.string().min(1),
    triage: z
      .object({
        team: z.string().min(1),
        sprint: z.string().min(1),
        releaseWindow: z.string().min(1),
        triageGoal: z.string().min(1),
      })
      .strict(),
    triageCriteria: z.array(z.string().min(1)).min(3).max(5),
    issues: z.array(IssueSchema).min(2).max(5),
    primaryActions: z.array(IssueTriageActionSchema).min(1).max(3),
  })
  .strict();

export type IssueTriageUiIntent = z.infer<typeof IssueTriageUiIntentSchema>;

export const issueTriageUiIntentJsonSchema = {
  type: 'object',
  properties: {
    title: { type: 'string' },
    summary: { type: 'string' },
    triage: {
      type: 'object',
      properties: {
        team: { type: 'string' },
        sprint: { type: 'string' },
        releaseWindow: { type: 'string' },
        triageGoal: { type: 'string' },
      },
      required: ['team', 'sprint', 'releaseWindow', 'triageGoal'],
      additionalProperties: false,
    },
    triageCriteria: {
      type: 'array',
      minItems: 3,
      maxItems: 5,
      items: { type: 'string' },
    },
    issues: {
      type: 'array',
      minItems: 2,
      maxItems: 5,
      items: {
        type: 'object',
        properties: {
          id: { type: 'string', pattern: '^[a-z0-9-]+$' },
          title: { type: 'string' },
          severity: { type: 'string', enum: ['critical', 'high', 'medium', 'low'] },
          area: { type: 'string' },
          customerImpact: { type: 'string' },
          summary: { type: 'string' },
          reproSteps: {
            type: 'array',
            minItems: 2,
            maxItems: 4,
            items: { type: 'string' },
          },
          evidence: {
            type: 'array',
            minItems: 2,
            maxItems: 4,
            items: { type: 'string' },
          },
          recommendation: { type: 'string' },
          ownerSuggestion: { type: 'string' },
        },
        required: [
          'id',
          'title',
          'severity',
          'area',
          'customerImpact',
          'summary',
          'reproSteps',
          'evidence',
          'recommendation',
          'ownerSuggestion',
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
            enum: ['assign-owner', 'prioritize-fix', 'request-more-info'],
          },
          label: { type: 'string' },
        },
        required: ['id', 'label'],
        additionalProperties: false,
      },
    },
  },
  required: ['title', 'summary', 'triage', 'triageCriteria', 'issues', 'primaryActions'],
  additionalProperties: false,
} as const;

export function parseIssueTriageUiIntent(value: unknown): IssueTriageUiIntent {
  return IssueTriageUiIntentSchema.parse(value);
}
