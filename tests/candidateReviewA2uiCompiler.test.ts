import { describe, expect, it } from 'vitest';
import {
  collectCandidateReviewA2uiComponentIds,
  compileCandidateReviewIntentToA2ui,
} from '../shared/candidateReviewA2uiCompiler';
import { exampleCandidateReviewProfileIntent } from '../shared/a2ui-generation-profiles/candidate-review/examples';

describe('compileCandidateReviewIntentToA2ui', () => {
  it('emits the expected data model paths and candidate tabs', () => {
    const messages = compileCandidateReviewIntentToA2ui(exampleCandidateReviewProfileIntent);
    const dataModelPaths = messages
      .map((message) => (message.updateDataModel as { path?: string } | undefined)?.path)
      .filter((path): path is string => typeof path === 'string');
    const componentIds = collectCandidateReviewA2uiComponentIds(messages);
    const tabs = (
      messages.find((message) => 'updateComponents' in message)?.updateComponents as
        | { components?: Array<Record<string, unknown>> }
        | undefined
    )?.components?.find((component) => component.id === 'candidate-tabs');

    expect(dataModelPaths).toEqual(['/role', '/candidates']);
    expect(componentIds).toEqual(
      expect.arrayContaining([
        'root',
        'header-card',
        'role-details-card',
        'criteria-card',
        'candidate-tabs',
        'actions-row',
      ]),
    );
    expect(tabs).toMatchObject({
      component: 'Tabs',
      tabs: exampleCandidateReviewProfileIntent.candidates.map((candidate) => ({
        title: candidate.name,
        child: `candidate-${candidate.id}-pane`,
      })),
    });
  });
});
