import { compileRestaurantIntentToA2ui } from '../../a2uiCompiler';
import type { RestaurantUiIntent } from '../../restaurantIntent';
import profileFixture from './profile.fixture.json';
import {
  validateRestaurantIntentAgainstProfile,
  validateRestaurantMessagesAgainstProfile,
} from './validate';
import type { RestaurantA2uiGenerationProfile } from '../core/types';

export const restaurantGenerationProfile = profileFixture as RestaurantA2uiGenerationProfile;

export const exampleRestaurantProfileIntent: RestaurantUiIntent = {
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
  primaryActions: [
    { id: 'confirm-reservation', label: 'Confirm reservation' },
    { id: 'refine-search', label: 'Refine search' },
  ],
};

export const exampleRestaurantProfileMessages = compileRestaurantIntentToA2ui(
  exampleRestaurantProfileIntent,
  { visualRules: restaurantGenerationProfile.visual_rules },
);

export const exampleRestaurantProfileValidation = {
  intent: validateRestaurantIntentAgainstProfile(
    exampleRestaurantProfileIntent,
    restaurantGenerationProfile,
  ),
  messages: validateRestaurantMessagesAgainstProfile(
    exampleRestaurantProfileMessages,
    restaurantGenerationProfile,
  ),
};
