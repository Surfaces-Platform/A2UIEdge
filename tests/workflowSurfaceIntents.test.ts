import { describe, expect, it } from 'vitest';
import { eventOpsPromptExample } from '../shared/eventOpsPromptExample';
import { parseEventOpsUiIntent } from '../shared/eventOpsIntent';
import { homeProjectPromptExample } from '../shared/homeProjectPromptExample';
import { parseHomeProjectUiIntent } from '../shared/homeProjectIntent';
import { lessonPlanPromptExample } from '../shared/lessonPlanPromptExample';
import { parseLessonPlanUiIntent } from '../shared/lessonPlanIntent';

describe('workflow proof surface intents', () => {
  it('parses the event-ops example and rejects unapproved actions', () => {
    expect(parseEventOpsUiIntent(eventOpsPromptExample.intent).primaryActions.map((action) => action.id)).toEqual([
      'assign-shift',
      'adjust-runbook',
      'flag-event-risk',
    ]);

    expect(() =>
      parseEventOpsUiIntent({
        ...eventOpsPromptExample.intent,
        primaryActions: [{ id: 'send-volunteer-text', label: 'Send volunteer text' }],
      }),
    ).toThrow();
  });

  it('parses the lesson-plan example and rejects unsupported activity modes', () => {
    expect(parseLessonPlanUiIntent(lessonPlanPromptExample.intent).primaryActions.map((action) => action.id)).toEqual([
      'adapt-difficulty',
      'create-materials',
      'plan-assessment',
    ]);

    expect(() =>
      parseLessonPlanUiIntent({
        ...lessonPlanPromptExample.intent,
        activities: [
          {
            ...lessonPlanPromptExample.intent.activities[0],
            mode: 'homework-only',
          },
          ...lessonPlanPromptExample.intent.activities.slice(1),
        ],
      }),
    ).toThrow();
  });

  it('parses the home-project example and rejects side-effect action IDs', () => {
    expect(parseHomeProjectUiIntent(homeProjectPromptExample.intent).primaryActions.map((action) => action.id)).toEqual([
      'revise-scope',
      'build-materials-list',
      'schedule-steps',
    ]);

    expect(() =>
      parseHomeProjectUiIntent({
        ...homeProjectPromptExample.intent,
        primaryActions: [{ id: 'buy-materials', label: 'Buy materials' }],
      }),
    ).toThrow();
  });
});
