import { z } from 'zod';

export const restaurantActionIds = ['confirm-reservation', 'refine-search'] as const;

const RestaurantActionSchema = z
  .object({
    id: z.enum(restaurantActionIds),
    label: z.string().min(1),
  })
  .strict();

export const RestaurantUiIntentSchema = z
  .object({
    title: z.string().min(1),
    summary: z.string().min(1),
    partySize: z.number().int().min(1).max(20),
    dateTime: z.string().min(1),
    cuisine: z.string().min(1),
    location: z.string().min(1),
    restaurants: z
      .array(
        z
          .object({
            id: z.string().regex(/^[a-z0-9-]+$/),
            name: z.string().min(1),
            cuisine: z.string().min(1),
            area: z.string().min(1),
            availability: z.string().min(1),
            note: z.string().min(1),
          })
          .strict(),
      )
      .min(1)
      .max(4),
    primaryActions: z
      .array(RestaurantActionSchema)
      .min(1)
      .max(3),
  })
  .strict();

export type RestaurantUiIntent = z.infer<typeof RestaurantUiIntentSchema>;

export const restaurantUiIntentJsonSchema = {
  type: 'object',
  properties: {
    title: { type: 'string' },
    summary: { type: 'string' },
    partySize: { type: 'integer', minimum: 1, maximum: 20 },
    dateTime: { type: 'string' },
    cuisine: { type: 'string' },
    location: { type: 'string' },
    restaurants: {
      type: 'array',
      minItems: 1,
      maxItems: 4,
      items: {
        type: 'object',
        properties: {
          id: { type: 'string', pattern: '^[a-z0-9-]+$' },
          name: { type: 'string' },
          cuisine: { type: 'string' },
          area: { type: 'string' },
          availability: { type: 'string' },
          note: { type: 'string' },
        },
        required: ['id', 'name', 'cuisine', 'area', 'availability', 'note'],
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
          id: { type: 'string', enum: restaurantActionIds },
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
    'partySize',
    'dateTime',
    'cuisine',
    'location',
    'restaurants',
    'primaryActions',
  ],
  additionalProperties: false,
} as const;

export function parseRestaurantUiIntent(value: unknown): RestaurantUiIntent {
  return RestaurantUiIntentSchema.parse(value);
}
