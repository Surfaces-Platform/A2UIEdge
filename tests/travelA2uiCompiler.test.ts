import { MessageProcessor } from '@a2ui/web_core/v0_9';
import { basicCatalog } from '@a2ui/react/v0_9';
import { describe, expect, it } from 'vitest';
import {
  collectTravelA2uiComponentIds,
  compileTravelIntentToA2ui,
  travelSurfaceId,
} from '../shared/travelA2uiCompiler';
import type { TravelUiIntent } from '../shared/travelIntent';

const intent: TravelUiIntent = {
  title: 'Portland weekend',
  summary: 'A relaxed three-day Portland itinerary for two travelers.',
  destination: 'Portland',
  dates: 'Friday to Sunday',
  travelers: 2,
  budget: '$900',
  pace: 'relaxed',
  lodging: {
    area: 'Pearl District',
    rationale: 'Walkable restaurants, transit, and easy access to downtown.',
  },
  dailyPlans: [
    {
      id: 'day-one',
      title: 'Day 1',
      theme: 'Arrival and neighborhood food',
      activities: [
        {
          id: 'arrive-check-in',
          timeOfDay: 'Afternoon',
          title: 'Arrive and check in',
          location: 'Pearl District',
          duration: '1 hour',
          note: 'Settle in before dinner.',
        },
        {
          id: 'dinner-walk',
          timeOfDay: 'Evening',
          title: 'Dinner and walk',
          location: 'Northwest Portland',
          duration: '3 hours',
          note: 'Pick a casual restaurant and walk nearby streets.',
        },
      ],
    },
    {
      id: 'day-two',
      title: 'Day 2',
      theme: 'Markets and gardens',
      activities: [
        {
          id: 'farmers-market',
          timeOfDay: 'Morning',
          title: 'Farmers market',
          location: 'PSU',
          duration: '2 hours',
          note: 'Sample local food and coffee.',
        },
        {
          id: 'japanese-garden',
          timeOfDay: 'Afternoon',
          title: 'Japanese Garden',
          location: 'Washington Park',
          duration: '3 hours',
          note: 'Keep the afternoon slow and scenic.',
        },
      ],
    },
  ],
  logistics: {
    arrival: 'Arrive Friday afternoon.',
    localTransport: 'Use light rail, streetcar, rideshare, and walking.',
    budgetNote: 'Keep lodging and meals balanced to stay near $900.',
  },
  primaryActions: [
    { id: 'save-itinerary', label: 'Save itinerary' },
    { id: 'refine-budget', label: 'Refine budget' },
  ],
};

describe('compileTravelIntentToA2ui', () => {
  it('compiles a stable v0.9 message sequence', () => {
    const messages = compileTravelIntentToA2ui(intent);

    expect(messages).toMatchSnapshot();
  });

  it('generates unique component IDs', () => {
    const messages = compileTravelIntentToA2ui(intent);
    const ids = collectTravelA2uiComponentIds(messages);

    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toContain('root');
    expect(ids).toContain('travel-action-save-itinerary');
    expect(ids).toContain('days-tabs');
  });

  it('emits actions and can be consumed by the A2UI processor', () => {
    const messages = compileTravelIntentToA2ui(intent);
    const processor = new MessageProcessor([basicCatalog]);

    expect(() => processor.processMessages(messages as never)).not.toThrow();
    expect(processor.model.getSurface(travelSurfaceId)).toBeTruthy();

    const update = messages.find((message) => 'updateComponents' in message);
    const components = (update?.updateComponents as { components: Array<Record<string, unknown>> }).components;
    const actionComponent = components.find((component) => component.id === 'travel-action-save-itinerary');

    expect(actionComponent).toMatchObject({
      component: 'Button',
      action: {
        event: {
          name: 'save-itinerary',
          context: {
            trip: { path: '/trip' },
            days: { path: '/days' },
          },
        },
      },
    });
  });
});
