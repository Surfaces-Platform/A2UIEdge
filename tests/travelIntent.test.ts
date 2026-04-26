import { describe, expect, it } from 'vitest';
import { parseTravelUiIntent } from '../shared/travelIntent';

const validIntent = {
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
  primaryActions: [{ id: 'save-itinerary', label: 'Save itinerary' }],
};

describe('TravelUiIntentSchema', () => {
  it('accepts a valid weekend itinerary intent', () => {
    expect(parseTravelUiIntent(validIntent)).toEqual(validIntent);
  });

  it('rejects malformed output with extra properties', () => {
    expect(() => parseTravelUiIntent({ ...validIntent, rawA2ui: [] })).toThrow();
  });

  it('rejects missing required fields', () => {
    const { destination: _destination, ...missingDestination } = validIntent;
    expect(() => parseTravelUiIntent(missingDestination)).toThrow();
  });

  it('rejects invalid ids', () => {
    const invalidId = {
      ...validIntent,
      dailyPlans: [{ ...validIntent.dailyPlans[0], id: 'Day One' }, validIntent.dailyPlans[1]],
    };

    expect(() => parseTravelUiIntent(invalidId)).toThrow();
  });

  it('rejects unapproved action ids', () => {
    expect(() =>
      parseTravelUiIntent({
        ...validIntent,
        primaryActions: [{ id: 'book-hotel', label: 'Book hotel' }],
      }),
    ).toThrow();
  });

  it('rejects out-of-range day and activity counts', () => {
    expect(() => parseTravelUiIntent({ ...validIntent, dailyPlans: [validIntent.dailyPlans[0]] })).toThrow();

    const tooFewActivities = {
      ...validIntent,
      dailyPlans: [
        {
          ...validIntent.dailyPlans[0],
          activities: [validIntent.dailyPlans[0].activities[0]],
        },
        validIntent.dailyPlans[1],
      ],
    };

    expect(() => parseTravelUiIntent(tooFewActivities)).toThrow();
  });
});
