import type { LessonPlanUiIntent } from './lessonPlanIntent';
import {
  collectWorkflowA2uiComponentIds,
  compileWorkflowIntentToA2ui,
  type WorkflowCompilerIntent,
} from './workflowA2uiCompiler';
import type { A2uiCompilerOptions } from './a2uiVisualRules';

const surfaceId = 'lesson-plan';

function toWorkflowIntent(intent: LessonPlanUiIntent): WorkflowCompilerIntent {
  return {
    surfaceId,
    title: intent.title,
    summary: intent.summary,
    contextPath: '/lesson',
    itemsPath: '/activities',
    criteriaKey: 'successCriteria',
    contextTitle: 'Class context',
    criteriaTitle: 'Success criteria',
    itemsTitle: 'Activities',
    contextFields: [
      { key: 'subject', label: 'Subject', value: intent.classContext.subject },
      { key: 'gradeBand', label: 'Grade band', value: intent.classContext.gradeBand },
      { key: 'duration', label: 'Duration', value: intent.classContext.duration },
      { key: 'learnerNeeds', label: 'Learner needs', value: intent.classContext.learnerNeeds },
      { key: 'learningGoal', label: 'Learning goal', value: intent.classContext.learningGoal },
    ],
    criteria: intent.successCriteria,
    items: intent.activities.map((activity) => ({
      id: activity.id,
      title: activity.title,
      meta: [`${activity.mode} / ${activity.duration}`, activity.studentOutcome],
      summary: activity.summary,
      detailTitle: 'Materials',
      details: activity.materials,
      supportTitle: 'Accessibility supports',
      supports: activity.accessibilitySupports,
      recommendationTitle: 'Assessment signal',
      recommendation: activity.assessmentSignal,
      ownerTitle: 'Teacher move',
      ownerSuggestion: activity.teacherMove,
    })),
    primaryActions: intent.primaryActions,
  };
}

export function compileLessonPlanIntentToA2ui(
  intent: LessonPlanUiIntent,
  options: A2uiCompilerOptions = {},
) {
  return compileWorkflowIntentToA2ui(toWorkflowIntent(intent), options);
}

export function collectLessonPlanA2uiComponentIds(messages: Record<string, unknown>[]): string[] {
  return collectWorkflowA2uiComponentIds(messages);
}

export const lessonPlanSurfaceId = surfaceId;
