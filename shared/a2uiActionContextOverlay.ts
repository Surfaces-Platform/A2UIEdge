import type { GenerationProfileSurface } from './a2ui-generation-profiles/core/types';

type ApplyActionContextInput = {
  experiment: GenerationProfileSurface;
  intent: unknown;
  actionContext?: Record<string, unknown>;
};

export function applyActionContextToIntent({
  experiment,
  intent,
  actionContext,
}: ApplyActionContextInput) {
  const intentRecord = readRecord(intent);
  if (!intentRecord || !actionContext) {
    return intent;
  }

  switch (experiment) {
    case 'travel':
      return applyTravelActionContext(intentRecord, actionContext);
    case 'candidate-review':
      return applyCandidateReviewActionContext(intentRecord, actionContext);
    case 'issue-triage':
      return applyIssueTriageActionContext(intentRecord, actionContext);
    case 'event-ops':
      return applyWorkflowActionContext({
        intent: intentRecord,
        actionContext,
        contextField: 'event',
        criteriaField: 'readinessCriteria',
        contextKeys: ['name', 'venue', 'dateWindow', 'audience', 'operatingGoal'],
      });
    case 'lesson-plan':
      return applyWorkflowActionContext({
        intent: intentRecord,
        actionContext,
        contextField: 'classContext',
        criteriaField: 'successCriteria',
        contextKeys: ['subject', 'gradeBand', 'duration', 'learnerNeeds', 'learningGoal'],
      });
    case 'home-project':
      return applyWorkflowActionContext({
        intent: intentRecord,
        actionContext,
        contextField: 'project',
        criteriaField: 'planningCriteria',
        contextKeys: ['space', 'weekendWindow', 'budget', 'skillLevel', 'objective'],
      });
    default:
      return applyRestaurantActionContext(intentRecord, actionContext);
  }
}

function applyRestaurantActionContext(
  intent: Record<string, unknown>,
  actionContext: Record<string, unknown>,
) {
  const next = { ...intent };
  const booking = readRecord(actionContext.booking);
  if (booking) {
    overlayString(next, booking, 'dateTime');
    overlayString(next, booking, 'cuisine');
    overlayString(next, booking, 'location');
    const partySize = readNumber(booking.partySize);
    if (partySize !== undefined) {
      next.partySize = partySize;
    }
  }

  return next;
}

function applyTravelActionContext(
  intent: Record<string, unknown>,
  actionContext: Record<string, unknown>,
) {
  const next = { ...intent };
  const trip = readRecord(actionContext.trip);
  if (trip) {
    overlayString(next, trip, 'destination');
    overlayString(next, trip, 'dates');
    overlayString(next, trip, 'travelers');
    overlayString(next, trip, 'budget');
    overlayString(next, trip, 'pace');
    overlayString(next, trip, 'lodging');
  }

  const lodging = readRecord(trip?.lodging);
  if (trip && lodging) {
    next.lodging = {
      ...readRecord(intent.lodging),
      ...pickKeys(lodging, ['area', 'rationale']),
    };
  }

  return next;
}

function applyCandidateReviewActionContext(
  intent: Record<string, unknown>,
  actionContext: Record<string, unknown>,
) {
  const next = { ...intent };
  const role = readRecord(actionContext.role);
  if (role) {
    next.role = {
      ...readRecord(intent.role),
      ...omitKeys(role, ['summary', 'reviewCriteria']),
    };
    overlayArray(next, role, 'reviewCriteria');
  }

  return next;
}

function applyIssueTriageActionContext(
  intent: Record<string, unknown>,
  actionContext: Record<string, unknown>,
) {
  const next = { ...intent };
  const triage = readRecord(actionContext.triage);
  if (triage) {
    next.triage = {
      ...readRecord(intent.triage),
      ...omitKeys(triage, ['summary', 'triageCriteria']),
    };
    overlayArray(next, triage, 'triageCriteria');
  }

  return next;
}

function applyWorkflowActionContext({
  intent,
  actionContext,
  contextField,
  criteriaField,
  contextKeys,
}: {
  intent: Record<string, unknown>;
  actionContext: Record<string, unknown>;
  contextField: 'event' | 'classContext' | 'project';
  criteriaField: 'readinessCriteria' | 'successCriteria' | 'planningCriteria';
  contextKeys: string[];
}) {
  const next = { ...intent };
  const context = readRecord(actionContext.context) ?? readRecord(actionContext[contextField]);
  if (context) {
    next[contextField] = {
      ...readRecord(intent[contextField]),
      ...pickKeys(context, contextKeys),
    };
    overlayArray(next, context, criteriaField);
  }

  return next;
}

function overlayString(
  target: Record<string, unknown>,
  source: Record<string, unknown>,
  key: string,
) {
  const value = readString(source[key]);
  if (value !== undefined) {
    target[key] = value;
  }
}

function overlayArray(
  target: Record<string, unknown>,
  source: Record<string, unknown>,
  key: string,
) {
  if (Array.isArray(source[key])) {
    target[key] = source[key];
  }
}

function pickKeys(source: Record<string, unknown>, keys: string[]) {
  const picked: Record<string, unknown> = {};
  for (const key of keys) {
    const value = source[key];
    if (value !== undefined) {
      picked[key] = value;
    }
  }
  return picked;
}

function omitKeys(source: Record<string, unknown>, keys: string[]) {
  const omitted = { ...source };
  for (const key of keys) {
    delete omitted[key];
  }
  return omitted;
}

function readString(value: unknown) {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined;
}

function readNumber(value: unknown) {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }

  if (typeof value !== 'string' || value.trim().length === 0) {
    return undefined;
  }

  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function readRecord(value: unknown): Record<string, unknown> | undefined {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown>
    : undefined;
}
