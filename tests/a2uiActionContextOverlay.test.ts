import { describe, expect, it } from 'vitest';
import { exampleEventOpsProfileIntent } from '../shared/a2ui-generation-profiles/event-ops/examples';
import { exampleRestaurantProfileIntent } from '../shared/a2ui-generation-profiles/restaurant/examples';
import { exampleTravelProfileIntent } from '../shared/a2ui-generation-profiles/travel/examples';
import { applyActionContextToIntent } from '../shared/a2uiActionContextOverlay';

describe('applyActionContextToIntent', () => {
  it('lets edited restaurant action context override stale intent fields', () => {
    const intent = applyActionContextToIntent({
      experiment: 'restaurant',
      intent: exampleRestaurantProfileIntent,
      actionContext: {
        booking: {
          partySize: '4',
          dateTime: 'Friday at 8pm',
          cuisine: 'Japanese',
          location: 'north side',
        },
      },
    }) as Record<string, unknown>;

    expect(intent.partySize).toBe(4);
    expect(intent.dateTime).toBe('Friday at 8pm');
    expect(intent.cuisine).toBe('Japanese');
    expect(intent.location).toBe('north side');
  });

  it('maps generic travel action context into the typed travel intent', () => {
    const intent = applyActionContextToIntent({
      experiment: 'travel',
      intent: exampleTravelProfileIntent,
      actionContext: {
        trip: {
          destination: 'Mexico City',
          pace: 'food-first and walkable',
        },
      },
    }) as Record<string, unknown>;

    expect(intent.destination).toBe('Mexico City');
    expect(intent.pace).toBe('food-first and walkable');
    expect(intent.dailyPlans).toBe(exampleTravelProfileIntent.dailyPlans);
  });

  it('maps workflow context and items without leaking summary-only fields', () => {
    const intent = applyActionContextToIntent({
      experiment: 'event-ops',
      intent: exampleEventOpsProfileIntent,
      actionContext: {
        context: {
          summary: 'Updated runbook summary',
          name: 'Evening fundraiser',
          venue: 'Museum atrium',
          readinessCriteria: ['Staffing confirmed'],
        },
      },
    }) as Record<string, unknown>;

    expect(intent.event).toMatchObject({
      name: 'Evening fundraiser',
      venue: 'Museum atrium',
    });
    expect((intent.event as Record<string, unknown>).summary).toBeUndefined();
    expect(intent.summary).toBe(exampleEventOpsProfileIntent.summary);
    expect(intent.readinessCriteria).toEqual(['Staffing confirmed']);
    expect(intent.runbookItems).toBe(exampleEventOpsProfileIntent.runbookItems);
  });
});
