import { compileEventOpsIntentToA2ui } from '../../eventOpsA2uiCompiler';
import type { EventOpsUiIntent } from '../../eventOpsIntent';
import { eventOpsPromptExample } from '../../eventOpsPromptExample';
import profileFixture from './profile.fixture.json';
import type { EventOpsA2uiGenerationProfile } from '../core/types';
import {
  validateEventOpsIntentAgainstProfile,
  validateEventOpsMessagesAgainstProfile,
} from './validate';

export const eventOpsGenerationProfile = profileFixture as EventOpsA2uiGenerationProfile;

export const exampleEventOpsProfileIntent: EventOpsUiIntent = eventOpsPromptExample.intent;

export const exampleEventOpsProfileMessages = compileEventOpsIntentToA2ui(
  exampleEventOpsProfileIntent,
  { visualRules: eventOpsGenerationProfile.visual_rules },
);

export const exampleEventOpsProfileValidation = {
  intent: validateEventOpsIntentAgainstProfile(
    exampleEventOpsProfileIntent,
    eventOpsGenerationProfile,
  ),
  messages: validateEventOpsMessagesAgainstProfile(
    exampleEventOpsProfileMessages,
    eventOpsGenerationProfile,
  ),
};
