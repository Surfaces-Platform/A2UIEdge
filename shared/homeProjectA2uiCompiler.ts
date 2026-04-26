import type { HomeProjectUiIntent } from './homeProjectIntent';
import {
  collectWorkflowA2uiComponentIds,
  compileWorkflowIntentToA2ui,
  type WorkflowCompilerIntent,
} from './workflowA2uiCompiler';
import type { A2uiCompilerOptions } from './a2uiVisualRules';

const surfaceId = 'home-project';

function toWorkflowIntent(intent: HomeProjectUiIntent): WorkflowCompilerIntent {
  return {
    surfaceId,
    title: intent.title,
    summary: intent.summary,
    contextPath: '/project',
    itemsPath: '/tasks',
    criteriaKey: 'planningCriteria',
    contextTitle: 'Project context',
    criteriaTitle: 'Planning criteria',
    itemsTitle: 'Project tasks',
    contextFields: [
      { key: 'space', label: 'Space', value: intent.project.space },
      { key: 'weekendWindow', label: 'Weekend window', value: intent.project.weekendWindow },
      { key: 'budget', label: 'Budget', value: intent.project.budget },
      { key: 'skillLevel', label: 'Skill level', value: intent.project.skillLevel },
      { key: 'objective', label: 'Objective', value: intent.project.objective },
    ],
    criteria: intent.planningCriteria,
    items: intent.tasks.map((task) => ({
      id: task.id,
      title: task.title,
      meta: [`${task.phase} / ${task.estimatedTime}`, `Priority: ${task.priority}`],
      summary: task.summary,
      detailTitle: 'Materials',
      details: task.materials,
      supportTitle: 'Risks',
      supports: task.risks,
      recommendationTitle: 'Next step',
      recommendation: task.nextStep,
      ownerTitle: 'Owner suggestion',
      ownerSuggestion: task.ownerSuggestion,
    })),
    primaryActions: intent.primaryActions,
  };
}

export function compileHomeProjectIntentToA2ui(
  intent: HomeProjectUiIntent,
  options: A2uiCompilerOptions = {},
) {
  return compileWorkflowIntentToA2ui(toWorkflowIntent(intent), options);
}

export function collectHomeProjectA2uiComponentIds(messages: Record<string, unknown>[]): string[] {
  return collectWorkflowA2uiComponentIds(messages);
}

export const homeProjectSurfaceId = surfaceId;
