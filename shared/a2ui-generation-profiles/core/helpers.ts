import type {
  A2uiGenerationProfileIssue,
  A2uiGenerationProfileValidation,
} from './types';
import { elevatedVisualRecipeId } from '../../a2uiVisualRules';

export type JsonRecord = Record<string, unknown>;

export function isRecord(value: unknown): value is JsonRecord {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function readRecord(value: unknown) {
  return isRecord(value) ? value : undefined;
}

export function isBlank(value: unknown) {
  return value === undefined || value === null || (typeof value === 'string' && value.trim().length === 0);
}

export function createValidation(
  target: 'intent' | 'messages',
  issues: A2uiGenerationProfileIssue[],
): A2uiGenerationProfileValidation {
  const hasFailures = issues.some((issue) => issue.severity === 'fail');
  const hasWarnings = issues.some((issue) => issue.severity === 'warn');

  return {
    version: '1.0.0',
    kind: 'a2ui_generation_profile_validation',
    target,
    status: hasFailures ? 'fail' : hasWarnings ? 'warn' : 'pass',
    issues,
  };
}

export function addRuntimeBudgetIssues(
  maxHotPathCalls: number,
  runtimeContext: JsonRecord,
  issues: A2uiGenerationProfileIssue[],
) {
  const hotPathCalls =
    typeof runtimeContext.ajkit_hot_path_calls === 'number' ? runtimeContext.ajkit_hot_path_calls : 0;

  if (hotPathCalls > maxHotPathCalls) {
    issues.push({
      code: 'ajkit_hot_path_budget_exceeded',
      severity: 'fail',
      message: `AJKit hot-path calls must be ${maxHotPathCalls}; received ${hotPathCalls}.`,
    });
  }
}

export function addVisualRuleIssues(
  visualRules: unknown,
  issues: A2uiGenerationProfileIssue[],
) {
  const rules = readRecord(visualRules);
  const actionEmphasis = readRecord(rules?.action_emphasis);
  const theme = readRecord(rules?.theme);

  if (rules?.recipe_id !== elevatedVisualRecipeId) {
    issues.push({
      code: 'unknown_visual_recipe',
      severity: 'fail',
      message: `Generation profile visual recipe ${String(rules?.recipe_id ?? '(missing)')} is not approved.`,
    });
  }

  if (
    rules?.surface_tone !== 'monochrome' ||
    rules?.density !== 'comfortable' ||
    actionEmphasis?.max_primary_actions !== 1 ||
    actionEmphasis?.secondary_variant !== 'borderless' ||
    theme?.primaryColor !== '#111111' ||
    theme?.agentDisplayName !== 'AJKit'
  ) {
    issues.push({
      code: 'invalid_visual_rules',
      severity: 'fail',
      message: 'Generation profile visual_rules must use the approved monochrome elevated-consistent recipe.',
    });
  }
}

export function readUpdateComponents(messages: JsonRecord[]) {
  return messages.flatMap((message) => {
    const updateComponents = readRecord(message.updateComponents);
    const components = Array.isArray(updateComponents?.components)
      ? updateComponents.components.filter(isRecord)
      : [];

    return [{ components }];
  });
}

export function collectDataModelPaths(messages: JsonRecord[]) {
  return new Set(
    messages
      .map((message) => {
        const updateDataModel = readRecord(message.updateDataModel);
        return typeof updateDataModel?.path === 'string' ? updateDataModel.path : '';
      })
      .filter(Boolean),
  );
}

export function collectBoundDataPaths(components: JsonRecord[]) {
  const paths = new Set<string>();

  for (const component of components) {
    for (const key of ['value', 'text']) {
      const binding = readRecord(component[key]);
      if (typeof binding?.path === 'string') {
        paths.add(binding.path);
      }
    }
  }

  return paths;
}

export function collectVisibleTextById(components: JsonRecord[]) {
  return new Map(
    components.flatMap((component) => {
      if (typeof component.id !== 'string' || component.component !== 'Text') {
        return [];
      }

      return [[component.id, typeof component.text === 'string' ? component.text : '']] as const;
    }),
  );
}

export function readStringArray(value: unknown) {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string')
    : [];
}
