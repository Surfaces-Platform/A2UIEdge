import type { EventOpsUiIntent } from '../../eventOpsIntent';
import type { EventOpsA2uiGenerationProfile } from '../core/types';
import type { JsonRecord } from '../core/helpers';
import {
  validateWorkflowIntentAgainstProfile,
  validateWorkflowMessagesAgainstProfile,
} from '../core/workflowValidate';

const config = {
  surfaceDomain: 'event-ops',
  surfaceLabel: 'Event operations',
  contextKey: 'event',
  itemsKey: 'runbookItems',
  criteriaKey: 'readinessCriteria',
} as const;

export function validateEventOpsIntentAgainstProfile(
  intent: EventOpsUiIntent | JsonRecord | null | undefined,
  profile: EventOpsA2uiGenerationProfile,
  runtimeContext: JsonRecord = {},
) {
  return validateWorkflowIntentAgainstProfile(intent, profile, config, runtimeContext);
}

export function validateEventOpsMessagesAgainstProfile(
  messages: JsonRecord[] | null | undefined,
  profile: EventOpsA2uiGenerationProfile,
  runtimeContext: JsonRecord = {},
) {
  return validateWorkflowMessagesAgainstProfile(messages, profile, config, runtimeContext);
}
