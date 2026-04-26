import { describe, expect, it } from 'vitest';
import {
  collectIssueTriageA2uiComponentIds,
  compileIssueTriageIntentToA2ui,
} from '../shared/issueTriageA2uiCompiler';
import {
  exampleIssueTriageProfileIntent,
  issueTriageGenerationProfile,
} from '../shared/a2ui-generation-profiles/issue-triage/examples';

describe('compileIssueTriageIntentToA2ui', () => {
  it('emits the expected data model paths and issue tabs', () => {
    const messages = compileIssueTriageIntentToA2ui(exampleIssueTriageProfileIntent);
    const dataModelPaths = messages
      .map((message) => (message.updateDataModel as { path?: string } | undefined)?.path)
      .filter((path): path is string => typeof path === 'string');
    const componentIds = collectIssueTriageA2uiComponentIds(messages);
    const tabs = (
      messages.find((message) => 'updateComponents' in message)?.updateComponents as
        | { components?: Array<Record<string, unknown>> }
        | undefined
    )?.components?.find((component) => component.id === 'issue-tabs');

    expect(dataModelPaths).toEqual(['/triage', '/issues']);
    expect(componentIds).toEqual(
      expect.arrayContaining([
        'root',
        'header-card',
        'triage-details-card',
        'criteria-card',
        'issue-tabs',
        'actions-row',
      ]),
    );
    expect(tabs).toMatchObject({
      component: 'Tabs',
      tabs: exampleIssueTriageProfileIntent.issues.map((issue) => ({
        title: issue.title,
        child: `issue-${issue.id}-pane`,
      })),
    });
  });

  it('applies AJKit visual recipe only when compiler options provide it', () => {
    const baselineMessages = compileIssueTriageIntentToA2ui(exampleIssueTriageProfileIntent);
    const elevatedMessages = compileIssueTriageIntentToA2ui(exampleIssueTriageProfileIntent, {
      visualRules: issueTriageGenerationProfile.visual_rules,
    });

    expect(baselineMessages[0]?.createSurface).not.toHaveProperty('theme');
    expect(elevatedMessages[0]?.createSurface).toMatchObject({
      theme: {
        primaryColor: '#111111',
        agentDisplayName: 'AJKit',
      },
    });

    expect(findComponent(baselineMessages, 'issue-action-prioritize-fix')).toMatchObject({
      variant: 'default',
    });
    expect(findComponent(elevatedMessages, 'issue-action-prioritize-fix')).toMatchObject({
      variant: 'borderless',
    });
  });

  it('strips leading Markdown heading markers from generated issue headings', () => {
    const messages = compileIssueTriageIntentToA2ui({
      ...exampleIssueTriageProfileIntent,
      title: '# Pre-Release Payments Reliability Triage',
      issues: exampleIssueTriageProfileIntent.issues.map((issue, index) =>
        index === 0 ? { ...issue, title: '### Checkout spinner never resolves' } : issue,
      ),
    });
    const components = getComponents(messages);
    const issuesDataModel = messages.find(
      (message) => (message.updateDataModel as { path?: string } | undefined)?.path === '/issues',
    )?.updateDataModel as { value?: Array<{ title?: string }> } | undefined;

    expect(findComponent(messages, 'title')).toMatchObject({
      text: 'Pre-Release Payments Reliability Triage',
      variant: 'h1',
    });
    expect(findComponent(messages, 'triage-details-title')).toMatchObject({
      text: 'Triage details',
      variant: 'h2',
    });
    expect(components.find((component) => component.id === 'issue-tabs')).toMatchObject({
      tabs: expect.arrayContaining([
        {
          title: 'Checkout spinner never resolves',
          child: 'issue-checkout-spinner-hang-pane',
        },
      ]),
    });
    expect(issuesDataModel?.value?.[0]?.title).toBe('Checkout spinner never resolves');
  });
});

function findComponent(messages: Array<Record<string, unknown>>, id: string) {
  return getComponents(messages).find((component) => component.id === id);
}

function getComponents(messages: Array<Record<string, unknown>>) {
  const components = (
    messages.find((message) => 'updateComponents' in message)?.updateComponents as
      | { components?: Array<Record<string, unknown>> }
      | undefined
  )?.components;

  return components ?? [];
}
