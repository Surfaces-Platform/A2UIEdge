import type { EventOpsUiIntent } from './eventOpsIntent';
import {
  collectWorkflowA2uiComponentIds,
  compileWorkflowIntentToA2ui,
  type WorkflowCompilerIntent,
} from './workflowA2uiCompiler';
import type { A2uiCompilerOptions } from './a2uiVisualRules';

const surfaceId = 'event-ops';

function toWorkflowIntent(intent: EventOpsUiIntent): WorkflowCompilerIntent {
  return {
    surfaceId,
    title: intent.title,
    summary: intent.summary,
    contextPath: '/event',
    itemsPath: '/runbookItems',
    criteriaKey: 'readinessCriteria',
    contextTitle: 'Event context',
    criteriaTitle: 'Readiness criteria',
    itemsTitle: 'Runbook',
    contextFields: [
      { key: 'name', label: 'Event', value: intent.event.name },
      { key: 'venue', label: 'Venue', value: intent.event.venue },
      { key: 'dateWindow', label: 'Date window', value: intent.event.dateWindow },
      { key: 'audience', label: 'Audience', value: intent.event.audience },
      { key: 'operatingGoal', label: 'Operating goal', value: intent.event.operatingGoal },
    ],
    criteria: intent.readinessCriteria,
    items: intent.runbookItems.map((item) => ({
      id: item.id,
      title: item.title,
      meta: [`${item.phase} / ${item.timing}`, `Owner: ${item.owner}`, `Risk: ${item.riskLevel}`],
      summary: item.summary,
      detailTitle: 'Dependencies',
      details: item.dependencies,
      supportTitle: 'Risks',
      supports: item.risks,
      recommendationTitle: 'Day-of adjustment',
      recommendation: item.dayOfAdjustment,
      ownerTitle: 'Owner',
      ownerSuggestion: item.owner,
    })),
    primaryActions: intent.primaryActions,
  };
}

export function compileEventOpsIntentToA2ui(
  intent: EventOpsUiIntent,
  options: A2uiCompilerOptions = {},
) {
  return compileWorkflowIntentToA2ui(toWorkflowIntent(intent), options);
}

export function collectEventOpsA2uiComponentIds(messages: Record<string, unknown>[]): string[] {
  return collectWorkflowA2uiComponentIds(messages);
}

export const eventOpsSurfaceId = surfaceId;
