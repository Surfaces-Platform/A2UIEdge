import type { HomeProjectUiIntent } from '../../homeProjectIntent';
import type { HomeProjectA2uiGenerationProfile } from '../core/types';
import type { JsonRecord } from '../core/helpers';
import {
  validateWorkflowIntentAgainstProfile,
  validateWorkflowMessagesAgainstProfile,
} from '../core/workflowValidate';

const config = {
  surfaceDomain: 'home-project',
  surfaceLabel: 'Home project',
  contextKey: 'project',
  itemsKey: 'tasks',
  criteriaKey: 'planningCriteria',
} as const;

export function validateHomeProjectIntentAgainstProfile(
  intent: HomeProjectUiIntent | JsonRecord | null | undefined,
  profile: HomeProjectA2uiGenerationProfile,
  runtimeContext: JsonRecord = {},
) {
  return validateWorkflowIntentAgainstProfile(intent, profile, config, runtimeContext);
}

export function validateHomeProjectMessagesAgainstProfile(
  messages: JsonRecord[] | null | undefined,
  profile: HomeProjectA2uiGenerationProfile,
  runtimeContext: JsonRecord = {},
) {
  return validateWorkflowMessagesAgainstProfile(messages, profile, config, runtimeContext);
}
