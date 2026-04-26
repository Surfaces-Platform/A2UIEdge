import { describe, expect, it } from 'vitest';
import { parseRestaurantUiIntent } from '../shared/restaurantIntent';

const validIntent = {
  title: 'Dinner near Hayes Valley',
  summary: 'A two-person Italian reservation for tomorrow evening.',
  partySize: 2,
  dateTime: 'tomorrow at 7 PM',
  cuisine: 'Italian',
  location: 'Hayes Valley',
  restaurants: [
    {
      id: 'bella-sera',
      name: 'Bella Sera',
      cuisine: 'Italian',
      area: 'Hayes Valley',
      availability: '7:00 PM',
      note: 'Quiet tables and fresh pasta.',
    },
  ],
  primaryActions: [{ id: 'confirm-reservation', label: 'Confirm reservation' }],
};

describe('RestaurantUiIntentSchema', () => {
  it('accepts a valid restaurant UI intent', () => {
    expect(parseRestaurantUiIntent(validIntent)).toEqual(validIntent);
  });

  it('rejects malformed output with extra properties', () => {
    expect(() => parseRestaurantUiIntent({ ...validIntent, rawA2ui: [] })).toThrow();
  });

  it('rejects missing required fields', () => {
    const { title: _title, ...missingTitle } = validIntent;
    expect(() => parseRestaurantUiIntent(missingTitle)).toThrow();
  });

  it('rejects unapproved action ids', () => {
    expect(() =>
      parseRestaurantUiIntent({
        ...validIntent,
        primaryActions: [{ id: 'view-reservation', label: 'View reservation' }],
      }),
    ).toThrow();
  });
});
