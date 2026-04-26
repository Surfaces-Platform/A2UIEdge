import { describe, expect, it } from 'vitest';
import {
  createRestaurantDatasetSourceResponse,
  normalizeRestaurantDatasetPayload,
  parseRestaurantDatasetCity,
} from '../server/restaurantDataset';

describe('restaurant dataset', () => {
  it('serves the SF seed dataset and rejects unsupported cities', () => {
    const dataset = createRestaurantDatasetSourceResponse('SF');

    expect(dataset).toMatchObject({
      city: 'SF',
      datasetId: 'sf-restaurants.v2',
      version: '2.0.0',
    });
    expect(dataset.restaurants).toHaveLength(500);
    expect(dataset.restaurants[0]).toMatchObject({
      id: expect.any(String),
      name: expect.any(String),
      cuisine: expect.any(String),
      area: expect.any(String),
      availability: expect.any(String),
      note: expect.any(String),
      businessHours: expect.any(String),
      mealPeriods: expect.any(Array),
    });
    expect(new Set(dataset.restaurants.map((restaurant) => restaurant.area)).size).toBeGreaterThanOrEqual(20);
    expect(new Set(dataset.restaurants.map((restaurant) => restaurant.cuisine)).size).toBeGreaterThanOrEqual(15);
    expect(parseRestaurantDatasetCity('San Francisco')).toBe('SF');
    expect(() => createRestaurantDatasetSourceResponse('Oakland')).toThrow('Only SF is available');
  });

  it('normalizes array and object payloads, filters invalid records, slugifies ids, and caps output', () => {
    const payload = {
      datasetId: 'custom-restaurants',
      version: '2026-04-25',
      restaurants: [
        {
          id: 'Fancy Place!',
          name: 'Fancy Place',
          cuisine: 'Italian',
          neighborhood: 'Hayes Valley',
          description: 'Fresh pasta and wine.',
        },
        { name: 'Sushi Bar', cuisine: 'Japanese', area: 'SoMa', availability: '7 PM', note: 'Counter seating.' },
        { id: 'missing-name', cuisine: 'Italian' },
        { name: 'Pasta Two', cuisine: 'Italian', area: 'Mission' },
        { name: 'Pasta Three', cuisine: 'Italian', area: 'North Beach' },
        { name: 'Pasta Four', cuisine: 'Italian', area: 'Noe Valley' },
      ],
    };

    const normalized = normalizeRestaurantDatasetPayload(payload, {
      city: 'SF',
      endpoint: 'http://api.test/restaurants?city=SF',
      source: 'http',
      cuisineFallback: 'Italian',
      maxRestaurants: 2,
    });

    expect(normalized).toMatchObject({
      status: 'ready',
      city: 'SF',
      datasetId: 'custom-restaurants',
      version: '2026-04-25',
      endpoint: 'http://api.test/restaurants?city=SF',
      source: 'http',
      sourceRecordCount: 5,
      recordCount: 2,
    });
    expect(normalized.restaurants).toEqual([
      {
        id: 'fancy-place',
        name: 'Fancy Place',
        cuisine: 'Italian',
        area: 'Hayes Valley',
        availability: 'Availability not verified',
        note: 'Fresh pasta and wine.',
      },
      {
        id: 'pasta-two',
        name: 'Pasta Two',
        cuisine: 'Italian',
        area: 'Mission',
        availability: 'Availability not verified',
        note: 'Local API restaurant candidate.',
      },
    ]);

    const arrayPayload = normalizeRestaurantDatasetPayload([{ name: 'Only Name' }], {
      city: 'SF',
      endpoint: '/restaurants?city=SF',
      source: 'local-source',
      cuisineFallback: 'Restaurant',
    });
    expect(arrayPayload.restaurants[0]).toMatchObject({
      id: 'only-name',
      name: 'Only Name',
      cuisine: 'Restaurant',
      area: 'San Francisco',
    });
  });
});
