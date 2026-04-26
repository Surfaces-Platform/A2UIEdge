import { z } from 'zod';

const kebabCaseId = /^[a-z0-9-]+$/;
export const travelActionIds = ['save-itinerary', 'refine-budget', 'swap-activity'] as const;

const TravelActionSchema = z
  .object({
    id: z.enum(travelActionIds),
    label: z.string().min(1),
  })
  .strict();

const TravelActivitySchema = z
  .object({
    id: z.string().regex(kebabCaseId),
    timeOfDay: z.string().min(1),
    title: z.string().min(1),
    location: z.string().min(1),
    duration: z.string().min(1),
    note: z.string().min(1),
  })
  .strict();

const TravelDayPlanSchema = z
  .object({
    id: z.string().regex(kebabCaseId),
    title: z.string().min(1),
    theme: z.string().min(1),
    activities: z.array(TravelActivitySchema).min(2).max(4),
  })
  .strict();

export const TravelUiIntentSchema = z
  .object({
    title: z.string().min(1),
    summary: z.string().min(1),
    destination: z.string().min(1),
    dates: z.string().min(1),
    travelers: z.number().int().min(1).max(20),
    budget: z.string().min(1),
    pace: z.string().min(1),
    lodging: z
      .object({
        area: z.string().min(1),
        rationale: z.string().min(1),
      })
      .strict(),
    dailyPlans: z.array(TravelDayPlanSchema).min(2).max(4),
    logistics: z
      .object({
        arrival: z.string().min(1),
        localTransport: z.string().min(1),
        budgetNote: z.string().min(1),
      })
      .strict(),
    primaryActions: z.array(TravelActionSchema).min(1).max(3),
  })
  .strict();

export type TravelUiIntent = z.infer<typeof TravelUiIntentSchema>;

export const travelUiIntentJsonSchema = {
  type: 'object',
  properties: {
    title: { type: 'string' },
    summary: { type: 'string' },
    destination: { type: 'string' },
    dates: { type: 'string' },
    travelers: { type: 'integer', minimum: 1, maximum: 20 },
    budget: { type: 'string' },
    pace: { type: 'string' },
    lodging: {
      type: 'object',
      properties: {
        area: { type: 'string' },
        rationale: { type: 'string' },
      },
      required: ['area', 'rationale'],
      additionalProperties: false,
    },
    dailyPlans: {
      type: 'array',
      minItems: 2,
      maxItems: 4,
      items: {
        type: 'object',
        properties: {
          id: { type: 'string', pattern: '^[a-z0-9-]+$' },
          title: { type: 'string' },
          theme: { type: 'string' },
          activities: {
            type: 'array',
            minItems: 2,
            maxItems: 4,
            items: {
              type: 'object',
              properties: {
                id: { type: 'string', pattern: '^[a-z0-9-]+$' },
                timeOfDay: { type: 'string' },
                title: { type: 'string' },
                location: { type: 'string' },
                duration: { type: 'string' },
                note: { type: 'string' },
              },
              required: ['id', 'timeOfDay', 'title', 'location', 'duration', 'note'],
              additionalProperties: false,
            },
          },
        },
        required: ['id', 'title', 'theme', 'activities'],
        additionalProperties: false,
      },
    },
    logistics: {
      type: 'object',
      properties: {
        arrival: { type: 'string' },
        localTransport: { type: 'string' },
        budgetNote: { type: 'string' },
      },
      required: ['arrival', 'localTransport', 'budgetNote'],
      additionalProperties: false,
    },
    primaryActions: {
      type: 'array',
      minItems: 1,
      maxItems: 3,
      items: {
        type: 'object',
        properties: {
          id: { type: 'string', enum: travelActionIds },
          label: { type: 'string' },
        },
        required: ['id', 'label'],
        additionalProperties: false,
      },
    },
  },
  required: [
    'title',
    'summary',
    'destination',
    'dates',
    'travelers',
    'budget',
    'pace',
    'lodging',
    'dailyPlans',
    'logistics',
    'primaryActions',
  ],
  additionalProperties: false,
} as const;

export function parseTravelUiIntent(value: unknown): TravelUiIntent {
  return TravelUiIntentSchema.parse(value);
}
