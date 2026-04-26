import type { IssueTriageUiIntent } from './issueTriageIntent';
import { headingString } from './a2uiText';
import { createSurfaceTheme, secondaryActionVariant, type A2uiCompilerOptions } from './a2uiVisualRules';

const surfaceId = 'issue-triage';
const catalogId = 'https://a2ui.org/specification/v0_9/basic_catalog.json';

type A2uiMessage = Record<string, unknown>;

function literalString(value: string) {
  return value;
}

function path(value: string) {
  return { path: value };
}

export function compileIssueTriageIntentToA2ui(
  intent: IssueTriageUiIntent,
  options: A2uiCompilerOptions = {},
): A2uiMessage[] {
  const issues = intent.issues.map((issue) => ({
    ...issue,
    title: headingString(issue.title),
  }));
  const actionIds = intent.primaryActions.map((action) => `issue-action-${action.id}`);
  const criteriaIds = intent.triageCriteria.map((_, index) => `triage-criteria-${index}`);

  const issuePanes = issues.flatMap((issue, index) => {
    const reproIds = issue.reproSteps.map((_, itemIndex) => `issue-${issue.id}-repro-${itemIndex}`);
    const evidenceIds = issue.evidence.map((_, itemIndex) => `issue-${issue.id}-evidence-${itemIndex}`);

    return [
      {
        id: `issue-${issue.id}-pane`,
        component: 'Column',
        children: [
          `issue-${issue.id}-overview-card`,
          `issue-${issue.id}-recommendation-card`,
          `issue-${issue.id}-repro-card`,
          `issue-${issue.id}-evidence-card`,
          `issue-${issue.id}-owner-card`,
        ],
      },
      {
        id: `issue-${issue.id}-overview-card`,
        component: 'Card',
        child: `issue-${issue.id}-overview-column`,
      },
      {
        id: `issue-${issue.id}-overview-column`,
        component: 'Column',
        children: [
          `issue-${issue.id}-title`,
          `issue-${issue.id}-severity`,
          `issue-${issue.id}-area`,
          `issue-${issue.id}-impact`,
          `issue-${issue.id}-summary`,
        ],
      },
      {
        id: `issue-${issue.id}-title`,
        component: 'Text',
        text: path(`/issues/${index}/title`),
        variant: 'h3',
      },
      {
        id: `issue-${issue.id}-severity`,
        component: 'Text',
        text: literalString(`Severity: ${issue.severity}`),
      },
      {
        id: `issue-${issue.id}-area`,
        component: 'Text',
        text: path(`/issues/${index}/area`),
      },
      {
        id: `issue-${issue.id}-impact`,
        component: 'Text',
        text: path(`/issues/${index}/customerImpact`),
      },
      {
        id: `issue-${issue.id}-summary`,
        component: 'Text',
        text: path(`/issues/${index}/summary`),
      },
      {
        id: `issue-${issue.id}-recommendation-card`,
        component: 'Card',
        child: `issue-${issue.id}-recommendation-column`,
      },
      {
        id: `issue-${issue.id}-recommendation-column`,
        component: 'Column',
        children: [`issue-${issue.id}-recommendation-title`, `issue-${issue.id}-recommendation-body`],
      },
      {
        id: `issue-${issue.id}-recommendation-title`,
        component: 'Text',
        text: literalString('Recommendation'),
        variant: 'h2',
      },
      {
        id: `issue-${issue.id}-recommendation-body`,
        component: 'Text',
        text: path(`/issues/${index}/recommendation`),
      },
      {
        id: `issue-${issue.id}-repro-card`,
        component: 'Card',
        child: `issue-${issue.id}-repro-column`,
      },
      {
        id: `issue-${issue.id}-repro-column`,
        component: 'Column',
        children: [`issue-${issue.id}-repro-title`, ...reproIds],
      },
      {
        id: `issue-${issue.id}-repro-title`,
        component: 'Text',
        text: literalString('Repro steps'),
        variant: 'h2',
      },
      ...issue.reproSteps.map((_, itemIndex) => ({
        id: `issue-${issue.id}-repro-${itemIndex}`,
        component: 'Text',
        text: path(`/issues/${index}/reproSteps/${itemIndex}`),
      })),
      {
        id: `issue-${issue.id}-evidence-card`,
        component: 'Card',
        child: `issue-${issue.id}-evidence-column`,
      },
      {
        id: `issue-${issue.id}-evidence-column`,
        component: 'Column',
        children: [`issue-${issue.id}-evidence-title`, ...evidenceIds],
      },
      {
        id: `issue-${issue.id}-evidence-title`,
        component: 'Text',
        text: literalString('Evidence'),
        variant: 'h2',
      },
      ...issue.evidence.map((_, itemIndex) => ({
        id: `issue-${issue.id}-evidence-${itemIndex}`,
        component: 'Text',
        text: path(`/issues/${index}/evidence/${itemIndex}`),
      })),
      {
        id: `issue-${issue.id}-owner-card`,
        component: 'Card',
        child: `issue-${issue.id}-owner-column`,
      },
      {
        id: `issue-${issue.id}-owner-column`,
        component: 'Column',
        children: [`issue-${issue.id}-owner-title`, `issue-${issue.id}-owner-body`],
      },
      {
        id: `issue-${issue.id}-owner-title`,
        component: 'Text',
        text: literalString('Owner suggestion'),
        variant: 'h2',
      },
      {
        id: `issue-${issue.id}-owner-body`,
        component: 'Text',
        text: path(`/issues/${index}/ownerSuggestion`),
      },
    ];
  });

  const components = [
    {
      id: 'root',
      component: 'Column',
      children: ['header-card', 'triage-details-card', 'criteria-card', 'issues-title', 'issue-tabs', 'actions-row'],
    },
    {
      id: 'header-card',
      component: 'Card',
      child: 'header-column',
    },
    {
      id: 'header-column',
      component: 'Column',
      children: ['title', 'summary'],
    },
    {
      id: 'title',
      component: 'Text',
      text: literalString(headingString(intent.title)),
      variant: 'h1',
    },
    {
      id: 'summary',
      component: 'Text',
      text: path('/triage/summary'),
    },
    {
      id: 'triage-details-card',
      component: 'Card',
      child: 'triage-details-column',
    },
    {
      id: 'triage-details-column',
      component: 'Column',
      children: ['triage-details-title', 'triage-team', 'triage-sprint', 'triage-release-window', 'triage-goal'],
    },
    {
      id: 'triage-details-title',
      component: 'Text',
      text: literalString('Triage details'),
      variant: 'h2',
    },
    {
      id: 'triage-team',
      component: 'TextField',
      label: literalString('Team'),
      value: path('/triage/team'),
    },
    {
      id: 'triage-sprint',
      component: 'TextField',
      label: literalString('Sprint'),
      value: path('/triage/sprint'),
    },
    {
      id: 'triage-release-window',
      component: 'TextField',
      label: literalString('Release window'),
      value: path('/triage/releaseWindow'),
    },
    {
      id: 'triage-goal',
      component: 'Text',
      text: path('/triage/triageGoal'),
    },
    {
      id: 'criteria-card',
      component: 'Card',
      child: 'criteria-column',
    },
    {
      id: 'criteria-column',
      component: 'Column',
      children: ['criteria-title', ...criteriaIds],
    },
    {
      id: 'criteria-title',
      component: 'Text',
      text: literalString('Triage criteria'),
      variant: 'h2',
    },
    ...intent.triageCriteria.map((_, index) => ({
      id: `triage-criteria-${index}`,
      component: 'Text',
      text: path(`/triage/triageCriteria/${index}`),
    })),
    {
      id: 'issues-title',
      component: 'Text',
      text: literalString('Issues'),
      variant: 'h2',
    },
    {
      id: 'issue-tabs',
      component: 'Tabs',
      tabs: issues.map((issue) => ({
        title: literalString(issue.title),
        child: `issue-${issue.id}-pane`,
      })),
    },
    ...issuePanes,
    {
      id: 'actions-row',
      component: 'Row',
      children: actionIds,
      align: 'center',
    },
    ...intent.primaryActions.map((action) => ({
      id: `issue-action-${action.id}`,
      component: 'Button',
      child: `issue-action-${action.id}-label`,
      variant: action.id === intent.primaryActions[0]?.id ? 'primary' : secondaryActionVariant(options),
      action: {
        event: {
          name: action.id,
          context: {
            triage: path('/triage'),
            issues: path('/issues'),
          },
        },
      },
    })),
    ...intent.primaryActions.map((action) => ({
      id: `issue-action-${action.id}-label`,
      component: 'Text',
      text: literalString(action.label),
    })),
  ];

  return [
    {
      version: 'v0.9',
      createSurface: {
        surfaceId,
        catalogId,
        ...(createSurfaceTheme(options) ? { theme: createSurfaceTheme(options) } : {}),
      },
    },
    {
      version: 'v0.9',
      updateDataModel: {
        surfaceId,
        path: '/triage',
        value: {
          summary: intent.summary,
          ...intent.triage,
          triageCriteria: intent.triageCriteria,
        },
      },
    },
    {
      version: 'v0.9',
      updateDataModel: {
        surfaceId,
        path: '/issues',
        value: issues,
      },
    },
    {
      version: 'v0.9',
      updateComponents: {
        surfaceId,
        components,
      },
    },
  ];
}

export function collectIssueTriageA2uiComponentIds(messages: A2uiMessage[]): string[] {
  return messages.flatMap((message) => {
    const update = message.updateComponents as { components?: Array<{ id: string }> } | undefined;
    return update?.components?.map((component) => component.id) ?? [];
  });
}

export const issueTriageSurfaceId = surfaceId;
