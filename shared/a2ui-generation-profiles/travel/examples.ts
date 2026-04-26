import { compileTravelIntentToA2ui } from '../../travelA2uiCompiler';
import type { TravelUiIntent } from '../../travelIntent';
import profileFixture from './profile.fixture.json';
import type { TravelA2uiGenerationProfile } from '../core/types';
import { validateTravelIntentAgainstProfile, validateTravelMessagesAgainstProfile } from './validate';

export const travelGenerationProfile = profileFixture as TravelA2uiGenerationProfile;

export const exampleTravelProfileIntent: TravelUiIntent = {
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

export const exampleTravelProfileMessages = compileTravelIntentToA2ui(
  exampleTravelProfileIntent,
  { visualRules: travelGenerationProfile.visual_rules },
);

export const exampleTravelProfileValidation = {
  intent: validateTravelIntentAgainstProfile(exampleTravelProfileIntent, travelGenerationProfile),
  messages: validateTravelMessagesAgainstProfile(exampleTravelProfileMessages, travelGenerationProfile),
};
