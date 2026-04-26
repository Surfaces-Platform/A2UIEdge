import { compileHomeProjectIntentToA2ui } from '../../homeProjectA2uiCompiler';
import type { HomeProjectUiIntent } from '../../homeProjectIntent';
import { homeProjectPromptExample } from '../../homeProjectPromptExample';
import profileFixture from './profile.fixture.json';
import type { HomeProjectA2uiGenerationProfile } from '../core/types';
import {
  validateHomeProjectIntentAgainstProfile,
  validateHomeProjectMessagesAgainstProfile,
} from './validate';

export const homeProjectGenerationProfile = profileFixture as HomeProjectA2uiGenerationProfile;

export const exampleHomeProjectProfileIntent: HomeProjectUiIntent = homeProjectPromptExample.intent;

export const exampleHomeProjectProfileMessages = compileHomeProjectIntentToA2ui(
  exampleHomeProjectProfileIntent,
  { visualRules: homeProjectGenerationProfile.visual_rules },
);

export const exampleHomeProjectProfileValidation = {
  intent: validateHomeProjectIntentAgainstProfile(
    exampleHomeProjectProfileIntent,
    homeProjectGenerationProfile,
  ),
  messages: validateHomeProjectMessagesAgainstProfile(
    exampleHomeProjectProfileMessages,
    homeProjectGenerationProfile,
  ),
};
