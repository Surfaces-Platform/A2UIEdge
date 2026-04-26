import type { LessonPlanUiIntent } from '../../lessonPlanIntent';
import type { LessonPlanA2uiGenerationProfile } from '../core/types';
import type { JsonRecord } from '../core/helpers';
import {
  validateWorkflowIntentAgainstProfile,
  validateWorkflowMessagesAgainstProfile,
} from '../core/workflowValidate';

const config = {
  surfaceDomain: 'lesson-plan',
  surfaceLabel: 'Lesson plan',
  contextKey: 'classContext',
  itemsKey: 'activities',
  criteriaKey: 'successCriteria',
} as const;

export function validateLessonPlanIntentAgainstProfile(
  intent: LessonPlanUiIntent | JsonRecord | null | undefined,
  profile: LessonPlanA2uiGenerationProfile,
  runtimeContext: JsonRecord = {},
) {
  return validateWorkflowIntentAgainstProfile(intent, profile, config, runtimeContext);
}

export function validateLessonPlanMessagesAgainstProfile(
  messages: JsonRecord[] | null | undefined,
  profile: LessonPlanA2uiGenerationProfile,
  runtimeContext: JsonRecord = {},
) {
  return validateWorkflowMessagesAgainstProfile(messages, profile, config, runtimeContext);
}
