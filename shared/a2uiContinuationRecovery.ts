import {
  createSurfaceTheme,
  secondaryActionVariant,
  type A2uiCompilerOptions,
} from './a2uiVisualRules';
import {
  getA2uiSurfaceActions,
  type ProductExperiment,
} from './a2uiSurfaceContracts';
import { restaurantSurfaceId } from './a2uiCompiler';
import { travelSurfaceId } from './travelA2uiCompiler';
import { candidateReviewSurfaceId } from './candidateReviewA2uiCompiler';
import { issueTriageSurfaceId } from './issueTriageA2uiCompiler';
import { eventOpsSurfaceId } from './eventOpsA2uiCompiler';
import { lessonPlanSurfaceId } from './lessonPlanA2uiCompiler';
import { homeProjectSurfaceId } from './homeProjectA2uiCompiler';
import {
  a2uiContinuationRecoveryUserMessage,
  type A2uiContinuationCoherenceIssue,
} from './a2uiContinuationCoherence';

const catalogId = 'https://a2ui.org/specification/v0_9/basic_catalog.json';
const recoveryTitle = 'Update needs regenerated options';
const recoveryEmptyMessage =
  'Conflicting generated options were suppressed. Refine again to regenerate them from the edited context.';

type A2uiMessage = Record<string, unknown>;

type RecoveryConfig = {
  surfaceId: string;
  contextEventKey: string;
  contextPath: string;
  contextActionKeys: string[];
  itemsEventKey: string;
  itemsPath: string;
  itemsActionKeys: string[];
  contextTitle: string;
};

type RecoveryAction = {
  id: string;
  label: string;
};

type RecoveryField = {
  id: string;
  label: string;
  path: string;
  value: string | number;
};

const recoveryConfigs: Record<ProductExperiment, RecoveryConfig> = {
  restaurant: {
    surfaceId: restaurantSurfaceId,
    contextEventKey: 'booking',
    contextPath: '/booking',
    contextActionKeys: ['booking'],
    itemsEventKey: 'restaurants',
    itemsPath: '/restaurants',
    itemsActionKeys: ['restaurants'],
    contextTitle: 'Edited booking context',
  },
  travel: {
    surfaceId: travelSurfaceId,
    contextEventKey: 'trip',
    contextPath: '/trip',
    contextActionKeys: ['trip'],
    itemsEventKey: 'days',
    itemsPath: '/days',
    itemsActionKeys: ['days'],
    contextTitle: 'Edited trip context',
  },
  'candidate-review': {
    surfaceId: candidateReviewSurfaceId,
    contextEventKey: 'role',
    contextPath: '/role',
    contextActionKeys: ['role'],
    itemsEventKey: 'candidates',
    itemsPath: '/candidates',
    itemsActionKeys: ['candidates'],
    contextTitle: 'Edited role context',
  },
  'issue-triage': {
    surfaceId: issueTriageSurfaceId,
    contextEventKey: 'triage',
    contextPath: '/triage',
    contextActionKeys: ['triage'],
    itemsEventKey: 'issues',
    itemsPath: '/issues',
    itemsActionKeys: ['issues'],
    contextTitle: 'Edited triage context',
  },
  'event-ops': {
    surfaceId: eventOpsSurfaceId,
    contextEventKey: 'context',
    contextPath: '/event',
    contextActionKeys: ['context', 'event'],
    itemsEventKey: 'items',
    itemsPath: '/runbookItems',
    itemsActionKeys: ['items', 'runbookItems'],
    contextTitle: 'Edited event context',
  },
  'lesson-plan': {
    surfaceId: lessonPlanSurfaceId,
    contextEventKey: 'context',
    contextPath: '/classContext',
    contextActionKeys: ['context', 'classContext'],
    itemsEventKey: 'items',
    itemsPath: '/activities',
    itemsActionKeys: ['items', 'activities'],
    contextTitle: 'Edited lesson context',
  },
  'home-project': {
    surfaceId: homeProjectSurfaceId,
    contextEventKey: 'context',
    contextPath: '/project',
    contextActionKeys: ['context', 'project'],
    itemsEventKey: 'items',
    itemsPath: '/tasks',
    itemsActionKeys: ['items', 'tasks'],
    contextTitle: 'Edited project context',
  },
};

function literalString(value: string) {
  return value;
}

function path(value: string) {
  return { path: value };
}

export function buildA2uiContinuationRecoveryIntent({
  experiment,
  actionContext,
}: {
  experiment: ProductExperiment;
  actionContext?: Record<string, unknown>;
}) {
  return {
    kind: 'a2ui_continuation_recovery',
    surface: experiment,
    title: recoveryTitle,
    summary: a2uiContinuationRecoveryUserMessage,
    authoritativeContext: createA2uiContinuationRecoveryActionContext({ experiment, actionContext }),
  };
}

export function createA2uiContinuationRecoveryActionContext({
  experiment,
  actionContext,
}: {
  experiment: ProductExperiment;
  actionContext?: Record<string, unknown>;
}) {
  const config = recoveryConfigs[experiment];
  const contextValue = readFirstRecord(actionContext, config.contextActionKeys) ?? {};

  return {
    [config.contextEventKey]: contextValue,
    [config.itemsEventKey]: [],
  };
}

export function compileA2uiContinuationRecoverySurface({
  experiment,
  actionContext,
  issues,
  allowedActionIds,
  options = {},
}: {
  experiment: ProductExperiment;
  actionContext?: Record<string, unknown>;
  issues: A2uiContinuationCoherenceIssue[];
  allowedActionIds: string[];
  options?: A2uiCompilerOptions;
}): A2uiMessage[] {
  const config = recoveryConfigs[experiment];
  const recoveryActionContext = createA2uiContinuationRecoveryActionContext({ experiment, actionContext });
  const contextValue = readRecord(recoveryActionContext[config.contextEventKey]) ?? {};
  const contextFields = collectContextFields(contextValue, config.contextPath);
  const actions = selectRecoveryActions(experiment, allowedActionIds);
  const actionIds = actions.map((action) => `recovery-action-${action.id}`);
  const contextChildren = contextFields.length > 0
    ? contextFields.map((field) => field.id)
    : ['recovery-context-empty'];
  const issueCountText =
    issues.length === 1
      ? '1 generated option conflicted with the edited context.'
      : `${issues.length} generated options conflicted with the edited context.`;

  const components = [
    {
      id: 'root',
      component: 'Column',
      children: ['recovery-header-card', 'recovery-context-card', 'recovery-options-card', 'recovery-actions-row'],
    },
    {
      id: 'recovery-header-card',
      component: 'Card',
      child: 'recovery-header-column',
    },
    {
      id: 'recovery-header-column',
      component: 'Column',
      children: ['recovery-title', 'recovery-message'],
    },
    {
      id: 'recovery-title',
      component: 'Text',
      text: literalString(recoveryTitle),
      variant: 'h1',
    },
    {
      id: 'recovery-message',
      component: 'Text',
      text: path('/recovery/userMessage'),
    },
    {
      id: 'recovery-context-card',
      component: 'Card',
      child: 'recovery-context-column',
    },
    {
      id: 'recovery-context-column',
      component: 'Column',
      children: ['recovery-context-title', ...contextChildren],
    },
    {
      id: 'recovery-context-title',
      component: 'Text',
      text: literalString(config.contextTitle),
      variant: 'h2',
    },
    ...contextFields.map((field) => ({
      id: field.id,
      component: 'TextField',
      label: literalString(field.label),
      value: path(field.path),
      ...(typeof field.value === 'number' ? { variant: 'number' } : {}),
    })),
    {
      id: 'recovery-context-empty',
      component: 'Text',
      text: literalString('No editable context was captured for this action.'),
    },
    {
      id: 'recovery-options-card',
      component: 'Card',
      child: 'recovery-options-column',
    },
    {
      id: 'recovery-options-column',
      component: 'Column',
      children: ['recovery-options-title', 'recovery-options-count', 'recovery-options-message'],
    },
    {
      id: 'recovery-options-title',
      component: 'Text',
      text: literalString('Options suppressed'),
      variant: 'h2',
    },
    {
      id: 'recovery-options-count',
      component: 'Text',
      text: literalString(issueCountText),
    },
    {
      id: 'recovery-options-message',
      component: 'Text',
      text: path('/recovery/emptyMessage'),
    },
    {
      id: 'recovery-actions-row',
      component: 'Row',
      children: actionIds,
      align: 'center',
    },
    ...actions.map((action, index) => ({
      id: `recovery-action-${action.id}`,
      component: 'Button',
      child: `recovery-action-${action.id}-label`,
      variant: index === 0 ? 'primary' : secondaryActionVariant(options),
      action: {
        event: {
          name: action.id,
          context: {
            [config.contextEventKey]: path(config.contextPath),
            [config.itemsEventKey]: path(config.itemsPath),
          },
        },
      },
    })),
    ...actions.map((action) => ({
      id: `recovery-action-${action.id}-label`,
      component: 'Text',
      text: literalString(action.label),
    })),
  ];

  return [
    {
      version: 'v0.9',
      createSurface: {
        surfaceId: config.surfaceId,
        catalogId,
        ...(createSurfaceTheme(options) ? { theme: createSurfaceTheme(options) } : {}),
      },
    },
    {
      version: 'v0.9',
      updateDataModel: {
        surfaceId: config.surfaceId,
        path: config.contextPath,
        value: contextValue,
      },
    },
    {
      version: 'v0.9',
      updateDataModel: {
        surfaceId: config.surfaceId,
        path: config.itemsPath,
        value: [],
      },
    },
    {
      version: 'v0.9',
      updateDataModel: {
        surfaceId: config.surfaceId,
        path: '/recovery',
        value: {
          userMessage: a2uiContinuationRecoveryUserMessage,
          emptyMessage: recoveryEmptyMessage,
        },
      },
    },
    {
      version: 'v0.9',
      updateComponents: {
        surfaceId: config.surfaceId,
        components,
      },
    },
  ];
}

function selectRecoveryActions(experiment: ProductExperiment, allowedActionIds: string[]): RecoveryAction[] {
  const allowed = new Set(allowedActionIds);
  const actions = getA2uiSurfaceActions(experiment).filter(
    (action) => allowed.size === 0 || allowed.has(action.id),
  );
  const recoveryActions = actions.filter((action) =>
    /\b(refine|request|adapt|revise|adjust|plan|build|swap|flag|create)\b/i.test(`${action.id} ${action.label}`),
  );

  return (recoveryActions.length > 0 ? recoveryActions : actions).slice(0, 2);
}

function collectContextFields(
  value: Record<string, unknown>,
  basePath: string,
  segments: string[] = [],
): RecoveryField[] {
  return Object.entries(value).flatMap(([key, fieldValue]) => {
    const nextSegments = [...segments, key];
    if (typeof fieldValue === 'string' || typeof fieldValue === 'number') {
      return [{
        id: `recovery-context-${nextSegments.join('-').replace(/[^a-zA-Z0-9_-]/g, '-')}`,
        label: labelFromPath(nextSegments),
        path: `${basePath}/${nextSegments.join('/')}`,
        value: fieldValue,
      }];
    }

    const nested = readRecord(fieldValue);
    if (nested) {
      return collectContextFields(nested, basePath, nextSegments);
    }

    return [];
  }).slice(0, 8);
}

function labelFromPath(segments: string[]) {
  return segments
    .map((segment) =>
      segment
        .replace(/([a-z0-9])([A-Z])/g, '$1 $2')
        .replace(/[-_]+/g, ' ')
        .replace(/\b\w/g, (letter) => letter.toUpperCase()),
    )
    .join(' ');
}

function readFirstRecord(value: unknown, keys: string[]) {
  const record = readRecord(value);
  if (!record) {
    return undefined;
  }

  for (const key of keys) {
    const nested = readRecord(record[key]);
    if (nested) {
      return nested;
    }
  }

  return undefined;
}

function readRecord(value: unknown): Record<string, unknown> | undefined {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown>
    : undefined;
}
