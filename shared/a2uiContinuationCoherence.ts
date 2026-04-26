import type { GenerationProfileSurface } from './a2ui-generation-profiles/core/types';

export type A2uiContinuationCoherenceIssue = {
  code: 'repeated_entity_context_mismatch';
  path: string;
  message: string;
  expected: string;
  actual?: string;
};

export type A2uiContinuationCoherenceStatus = 'coherent' | 'repaired' | 'recovered-redacted';

export type A2uiContinuationCoherenceMetadata = {
  status: A2uiContinuationCoherenceStatus;
  issues: A2uiContinuationCoherenceIssue[];
  repairAttempts: number;
  suppressedPaths: string[];
  userMessage?: string;
};

export const a2uiContinuationRecoveryUserMessage =
  'Continuation could not regenerate options matching your edited fields. Refine again to retry.';

type CoherenceInput = {
  experiment: GenerationProfileSurface;
  intent: unknown;
  actionContext?: Record<string, unknown>;
};

type CoherencePromptInput = CoherenceInput & {
  originalPrompt: string;
  issues: A2uiContinuationCoherenceIssue[];
  allowedActionIds: string[];
};

type RepeatedEntityRepairPromptInput = CoherenceInput & {
  issues: A2uiContinuationCoherenceIssue[];
  allowedActionIds: string[];
};

export function findA2uiContinuationCoherenceIssues({
  experiment,
  intent,
  actionContext,
}: CoherenceInput): A2uiContinuationCoherenceIssue[] {
  const intentRecord = readRecord(intent);
  if (!intentRecord || !actionContext) {
    return [];
  }

  if (experiment === 'restaurant') {
    return findRestaurantCoherenceIssues(intentRecord, actionContext);
  }

  const config = repeatedEntityConfigs[experiment];
  if (!config) {
    return [];
  }

  const authoritativeItems = readArray(actionContext[config.actionItemsKey]);
  const items = readArray(intentRecord[config.intentItemsKey]);
  if (authoritativeItems.length === 0 || items.length === 0) {
    return [];
  }

  return findRepeatedItemFieldConflicts({
    authoritativeItems,
    items,
    intentItemsKey: config.intentItemsKey,
    itemsLabel: config.itemsLabel,
  });
}

export function buildA2uiContinuationCoherencePrompt({
  experiment,
  originalPrompt,
  intent,
  actionContext,
  issues,
  allowedActionIds,
}: CoherencePromptInput) {
  return [
    `Repair ${experiment} continuation coherence. Return complete schema-valid JSON only.`,
    `Rules: actionContext is authoritative; regenerate stale repeated entities with fresh ids/names/details; do not relabel old entities; no CSS/classes/Markdown/prose; no external side effects; allowed actions=${allowedActionIds.join(', ')}.`,
    '',
    `Original: ${compactPromptText(originalPrompt)}`,
    '',
    'Detected coherence issues:',
    JSON.stringify(compactIssues(issues)),
    '',
    'Packet JSON:',
    JSON.stringify({
      actionContext: compactContinuationValue(actionContext ?? {}),
      intent: compactIntentForRepair(experiment, intent),
    }),
  ].join('\n');
}

export function buildA2uiRepeatedEntityRepairPrompt({
  experiment,
  intent,
  actionContext,
  issues,
  allowedActionIds,
}: RepeatedEntityRepairPromptInput) {
  return [
    `Repair only stale repeated entities for ${experiment}. Return complete schema-valid JSON.`,
    `Rules: keep scalar context exactly; replace conflicting repeated entities with fresh ids/names/details; no hardcoded substitutions/CSS/classes/Markdown/prose; no external side effects; allowed actions=${allowedActionIds.join(', ')}.`,
    '',
    'Detected repeated-entity conflicts:',
    JSON.stringify(compactIssues(issues)),
    '',
    'Packet JSON:',
    JSON.stringify({
      actionContext: compactContinuationValue(actionContext ?? {}),
      repeatedEntities: compactContinuationValue(readRepeatedEntities(experiment, intent)),
      intent: compactIntentForRepair(experiment, intent),
    }),
  ].join('\n');
}

export function getA2uiContinuationSuppressedPaths(issues: A2uiContinuationCoherenceIssue[]) {
  return [...new Set(issues.map((issue) => issue.path))];
}

function findRestaurantCoherenceIssues(
  intent: Record<string, unknown>,
  actionContext: Record<string, unknown>,
) {
  const booking = readRecord(actionContext.booking);
  const expectedCuisine = readString(booking?.cuisine) ?? readString(intent.cuisine);
  const restaurants = readArray(intent.restaurants);
  const previousRestaurants = readArray(actionContext.restaurants);
  if (!booking || !expectedCuisine || restaurants.length === 0) {
    return [];
  }

  const previousRestaurantContextChanged = previousRestaurants.some((restaurant) => {
    const previousCuisine = readString(restaurant.cuisine);
    return previousCuisine && !sameMeaning(previousCuisine, expectedCuisine);
  });
  const previousRestaurantIds = new Set(
    previousRestaurants.flatMap((restaurant) => {
      const id = readString(restaurant.id);
      return id ? [normalizeForSearch(id)] : [];
    }),
  );
  const previousRestaurantNames = new Set(
    previousRestaurants.flatMap((restaurant) => {
      const name = readString(restaurant.name);
      return name ? [normalizeForSearch(name)] : [];
    }),
  );

  return restaurants.flatMap((restaurant, index) => {
    const issues: A2uiContinuationCoherenceIssue[] = [];
    const actualCuisine = readString(restaurant.cuisine);
    if (actualCuisine && !sameMeaning(actualCuisine, expectedCuisine)) {
      issues.push({
        code: 'repeated_entity_context_mismatch',
        path: `/restaurants/${index}/cuisine`,
        expected: expectedCuisine,
        actual: actualCuisine,
        message: `Restaurant candidate ${index + 1} still uses "${actualCuisine}" while booking cuisine is "${expectedCuisine}".`,
      });
    }

    if (previousRestaurantContextChanged) {
      const candidateId = readString(restaurant.id);
      const candidateName = readString(restaurant.name);
      if (candidateId && previousRestaurantIds.has(normalizeForSearch(candidateId))) {
        issues.push({
          code: 'repeated_entity_context_mismatch',
          path: `/restaurants/${index}/id`,
          expected: `fresh repeated entity for ${expectedCuisine}`,
          actual: candidateId,
          message: `Restaurant candidate ${index + 1} reused old repeated entity id "${candidateId}" after the authoritative booking cuisine changed to "${expectedCuisine}".`,
        });
      }
      if (candidateName && previousRestaurantNames.has(normalizeForSearch(candidateName))) {
        issues.push({
          code: 'repeated_entity_context_mismatch',
          path: `/restaurants/${index}/name`,
          expected: `fresh repeated entity for ${expectedCuisine}`,
          actual: candidateName,
          message: `Restaurant candidate ${index + 1} reused old repeated entity name "${candidateName}" after the authoritative booking cuisine changed to "${expectedCuisine}".`,
        });
      }
    }

    return issues;
  });
}

const repeatedEntityConfigs: Partial<Record<GenerationProfileSurface, {
  actionItemsKey: string;
  intentItemsKey: string;
  itemsLabel: string;
}>> = {
  travel: {
    actionItemsKey: 'days',
    intentItemsKey: 'dailyPlans',
    itemsLabel: 'travel days',
  },
  'candidate-review': {
    actionItemsKey: 'candidates',
    intentItemsKey: 'candidates',
    itemsLabel: 'candidates',
  },
  'issue-triage': {
    actionItemsKey: 'issues',
    intentItemsKey: 'issues',
    itemsLabel: 'issues',
  },
  'event-ops': {
    actionItemsKey: 'items',
    intentItemsKey: 'runbookItems',
    itemsLabel: 'runbook items',
  },
  'lesson-plan': {
    actionItemsKey: 'items',
    intentItemsKey: 'activities',
    itemsLabel: 'lesson activities',
  },
  'home-project': {
    actionItemsKey: 'items',
    intentItemsKey: 'tasks',
    itemsLabel: 'project tasks',
  },
};

function readRepeatedEntities(experiment: GenerationProfileSurface, intent: unknown) {
  const record = readRecord(intent);
  if (!record) {
    return [];
  }

  if (experiment === 'restaurant') {
    return readArray(record.restaurants);
  }

  const config = repeatedEntityConfigs[experiment];
  return config ? readArray(record[config.intentItemsKey]) : [];
}

function compactIntentForRepair(experiment: GenerationProfileSurface, intent: unknown) {
  const record = readRecord(intent);
  if (!record) {
    return intent ?? null;
  }

  if (experiment === 'restaurant') {
    return compactContinuationValue(pickRecord(record, [
      'title',
      'summary',
      'partySize',
      'dateTime',
      'cuisine',
      'location',
      'restaurants',
      'primaryActions',
    ]));
  }

  const config = repeatedEntityConfigs[experiment];
  return compactContinuationValue({
    ...pickRecord(record, ['title', 'summary', 'primaryActions']),
    ...(config ? { [config.intentItemsKey]: readArray(record[config.intentItemsKey]) } : {}),
  });
}

function compactContinuationValue(value: unknown, depth = 0): unknown {
  if (typeof value === 'string') {
    return compactPromptText(value);
  }

  if (typeof value === 'number' || typeof value === 'boolean' || value === null || value === undefined) {
    return value;
  }

  if (Array.isArray(value)) {
    return value.slice(0, 5).map((item) => compactContinuationValue(item, depth + 1));
  }

  if (!readRecord(value) || depth > 5) {
    return undefined;
  }

  const compacted: Record<string, unknown> = {};
  for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
    if (nested === undefined) {
      continue;
    }
    compacted[key] = compactContinuationValue(nested, depth + 1);
  }
  return compacted;
}

function compactIssues(issues: A2uiContinuationCoherenceIssue[]) {
  return issues.map((issue) => ({
    path: issue.path,
    expected: issue.expected,
    actual: issue.actual,
    message: issue.message,
  }));
}

function compactPromptText(value: string) {
  return value.trim().replace(/\s+/g, ' ').slice(0, 1400);
}

function pickRecord(record: Record<string, unknown>, keys: string[]) {
  const picked: Record<string, unknown> = {};
  for (const key of keys) {
    if (record[key] !== undefined) {
      picked[key] = record[key];
    }
  }
  return picked;
}

function findRepeatedItemFieldConflicts({
  authoritativeItems,
  items,
  intentItemsKey,
  itemsLabel,
}: {
  authoritativeItems: Array<Record<string, unknown>>;
  items: Array<Record<string, unknown>>;
  intentItemsKey: string;
  itemsLabel: string;
}) {
  const itemsById = new Map(
    items
      .map((item) => [readString(item.id), item] as const)
      .filter((entry): entry is readonly [string, Record<string, unknown>] => Boolean(entry[0])),
  );

  return authoritativeItems.flatMap((authoritativeItem) => {
    const id = readString(authoritativeItem.id);
    const item = id ? itemsById.get(id) : undefined;
    if (!id || !item) {
      return [];
    }

    return Object.entries(authoritativeItem).flatMap(([key, expectedValue]) => {
      if (key === 'id' || !isComparableScalar(expectedValue)) {
        return [];
      }
      const actualValue = item[key];
      if (!isComparableScalar(actualValue) || sameMeaning(String(actualValue), String(expectedValue))) {
        return [];
      }

      return [{
        code: 'repeated_entity_context_mismatch' as const,
        path: `/${intentItemsKey}/${id}/${key}`,
        expected: String(expectedValue),
        actual: String(actualValue),
        message: `Repeated ${itemsLabel} item "${id}" has stale ${key} "${String(actualValue)}" instead of authoritative "${String(expectedValue)}".`,
      }];
    });
  });
}

function isComparableScalar(value: unknown) {
  return typeof value === 'string' || typeof value === 'number';
}

function sameMeaning(actual: string, expected: string) {
  return normalizeForSearch(actual) === normalizeForSearch(expected);
}

function normalizeForSearch(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function readArray(value: unknown): Array<Record<string, unknown>> {
  return Array.isArray(value)
    ? value.filter((item): item is Record<string, unknown> => Boolean(readRecord(item)))
    : [];
}

function readString(value: unknown) {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined;
}

function readRecord(value: unknown): Record<string, unknown> | undefined {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown>
    : undefined;
}
