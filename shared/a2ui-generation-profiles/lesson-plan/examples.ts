import { compileLessonPlanIntentToA2ui } from '../../lessonPlanA2uiCompiler';
import type { LessonPlanUiIntent } from '../../lessonPlanIntent';
import { lessonPlanPromptExample } from '../../lessonPlanPromptExample';
import profileFixture from './profile.fixture.json';
import type { LessonPlanA2uiGenerationProfile } from '../core/types';
import {
  validateLessonPlanIntentAgainstProfile,
  validateLessonPlanMessagesAgainstProfile,
} from './validate';

export const lessonPlanGenerationProfile = profileFixture as LessonPlanA2uiGenerationProfile;

export const exampleLessonPlanProfileIntent: LessonPlanUiIntent = lessonPlanPromptExample.intent;

export const exampleLessonPlanProfileMessages = compileLessonPlanIntentToA2ui(
  exampleLessonPlanProfileIntent,
  { visualRules: lessonPlanGenerationProfile.visual_rules },
);

export const exampleLessonPlanProfileValidation = {
  intent: validateLessonPlanIntentAgainstProfile(
    exampleLessonPlanProfileIntent,
    lessonPlanGenerationProfile,
  ),
  messages: validateLessonPlanMessagesAgainstProfile(
    exampleLessonPlanProfileMessages,
    lessonPlanGenerationProfile,
  ),
};
