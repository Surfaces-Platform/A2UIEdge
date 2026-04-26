import { getA2uiSurfaceActionIds } from '../shared/a2uiSurfaceContracts';

export type ActionContinuationInput = {
  surfaceLabel: string;
  experiment: string;
  originalPrompt: string;
  currentIntent: unknown;
  action: {
    name: string;
    sourceComponentId: string;
    surfaceId?: string;
    context?: unknown;
  };
};

function formatJson(value: unknown) {
  return JSON.stringify(value ?? null);
}

export function buildActionContinuationPrompt(input: ActionContinuationInput) {
  const actionContext = input.action.context ?? {};
  const approvedActionIds = getA2uiSurfaceActionIds(input.experiment);
  const packet = {
    currentIntent: compactContinuationValue(input.currentIntent),
    actionContext: compactContinuationValue(actionContext),
  };

  return [
    `Continue ${input.surfaceLabel} after client action "${input.action.name}".`,
    `Surface: ${input.experiment}; source: ${input.action.sourceComponentId}${input.action.surfaceId ? `; a2ui: ${input.action.surfaceId}` : ''}.`,
    approvedActionIds ? `Allowed actions: ${approvedActionIds.join(', ')}.` : null,
    `Original request: ${compactText(input.originalPrompt)}`,
    '',
    'Rules:',
    '- actionContext is authoritative over prompt/currentIntent for every included field.',
    '- If context changes repeated entities, regenerate fresh ids/names/details; do not relabel old entities.',
    '- Return only complete schema-valid JSON for the same product surface.',
    '- Use only allowed action IDs; do not claim external side effects happened.',
    '- Plain JSON string values only; no Markdown.',
    '',
    'Packet JSON:',
    formatJson(packet),
  ]
    .filter((line): line is string => line !== null)
    .join('\n');
}

function compactContinuationValue(value: unknown, depth = 0): unknown {
  if (typeof value === 'string') {
    return compactText(value);
  }

  if (typeof value === 'number' || typeof value === 'boolean' || value === null || value === undefined) {
    return value;
  }

  if (Array.isArray(value)) {
    return value.slice(0, 5).map((item) => compactContinuationValue(item, depth + 1));
  }

  if (typeof value !== 'object' || depth > 5) {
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

function compactText(value: string) {
  return value.trim().replace(/\s+/g, ' ').slice(0, 1400);
}
