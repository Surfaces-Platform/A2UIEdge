import type {
  A2uiGenerationProfile,
  A2uiGenerationProfileValidation,
} from './types';
import type { JsonRecord } from './helpers';
import {
  validateCandidateReviewIntentAgainstProfile,
  validateCandidateReviewMessagesAgainstProfile,
} from '../candidate-review/validate';
import {
  validateIssueTriageIntentAgainstProfile,
  validateIssueTriageMessagesAgainstProfile,
} from '../issue-triage/validate';
import {
  validateEventOpsIntentAgainstProfile,
  validateEventOpsMessagesAgainstProfile,
} from '../event-ops/validate';
import {
  validateHomeProjectIntentAgainstProfile,
  validateHomeProjectMessagesAgainstProfile,
} from '../home-project/validate';
import {
  validateLessonPlanIntentAgainstProfile,
  validateLessonPlanMessagesAgainstProfile,
} from '../lesson-plan/validate';
import { validateRestaurantIntentAgainstProfile, validateRestaurantMessagesAgainstProfile } from '../restaurant/validate';
import { validateTravelIntentAgainstProfile, validateTravelMessagesAgainstProfile } from '../travel/validate';

export function validateIntentAgainstProfile(
  intent: JsonRecord | null | undefined,
  profile: A2uiGenerationProfile,
  runtimeContext: Record<string, unknown> = {},
): A2uiGenerationProfileValidation {
  switch (profile.surface_domain) {
    case 'travel':
      return validateTravelIntentAgainstProfile(intent, profile, runtimeContext);
    case 'candidate-review':
      return validateCandidateReviewIntentAgainstProfile(intent, profile, runtimeContext);
    case 'issue-triage':
      return validateIssueTriageIntentAgainstProfile(intent, profile, runtimeContext);
    case 'event-ops':
      return validateEventOpsIntentAgainstProfile(intent, profile, runtimeContext);
    case 'lesson-plan':
      return validateLessonPlanIntentAgainstProfile(intent, profile, runtimeContext);
    case 'home-project':
      return validateHomeProjectIntentAgainstProfile(intent, profile, runtimeContext);
    default:
      return validateRestaurantIntentAgainstProfile(intent, profile, runtimeContext);
  }
}

export function validateMessagesAgainstProfile(
  messages: Array<Record<string, unknown>>,
  profile: A2uiGenerationProfile,
  runtimeContext: Record<string, unknown> = {},
): A2uiGenerationProfileValidation {
  switch (profile.surface_domain) {
    case 'travel':
      return validateTravelMessagesAgainstProfile(messages, profile, runtimeContext);
    case 'candidate-review':
      return validateCandidateReviewMessagesAgainstProfile(messages, profile, runtimeContext);
    case 'issue-triage':
      return validateIssueTriageMessagesAgainstProfile(messages, profile, runtimeContext);
    case 'event-ops':
      return validateEventOpsMessagesAgainstProfile(messages, profile, runtimeContext);
    case 'lesson-plan':
      return validateLessonPlanMessagesAgainstProfile(messages, profile, runtimeContext);
    case 'home-project':
      return validateHomeProjectMessagesAgainstProfile(messages, profile, runtimeContext);
    default:
      return validateRestaurantMessagesAgainstProfile(messages, profile, runtimeContext);
  }
}
