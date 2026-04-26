import type { CandidateReviewUiIntent } from './candidateReviewIntent';
import { headingString } from './a2uiText';
import { createSurfaceTheme, secondaryActionVariant, type A2uiCompilerOptions } from './a2uiVisualRules';

const surfaceId = 'candidate-review';
const catalogId = 'https://a2ui.org/specification/v0_9/basic_catalog.json';

type A2uiMessage = Record<string, unknown>;

function literalString(value: string) {
  return value;
}

function path(value: string) {
  return { path: value };
}

export function compileCandidateReviewIntentToA2ui(
  intent: CandidateReviewUiIntent,
  options: A2uiCompilerOptions = {},
): A2uiMessage[] {
  const candidates = intent.candidates.map((candidate) => ({
    ...candidate,
    name: headingString(candidate.name),
  }));
  const actionIds = intent.primaryActions.map((action) => `candidate-action-${action.id}`);

  const candidatePanes = candidates.flatMap((candidate, index) => {
    const strengthsIds = candidate.strengths.map((_, itemIndex) => `candidate-${candidate.id}-strength-${itemIndex}`);
    const concernsIds = candidate.concerns.map((_, itemIndex) => `candidate-${candidate.id}-concern-${itemIndex}`);
    const interviewFocusIds = candidate.interviewFocus.map(
      (_, itemIndex) => `candidate-${candidate.id}-focus-${itemIndex}`,
    );

    return [
      {
        id: `candidate-${candidate.id}-pane`,
        component: 'Column',
        children: [
          `candidate-${candidate.id}-overview-card`,
          `candidate-${candidate.id}-recommendation-card`,
          `candidate-${candidate.id}-strengths-card`,
          `candidate-${candidate.id}-concerns-card`,
          `candidate-${candidate.id}-focus-card`,
        ],
      },
      {
        id: `candidate-${candidate.id}-overview-card`,
        component: 'Card',
        child: `candidate-${candidate.id}-overview-column`,
      },
      {
        id: `candidate-${candidate.id}-overview-column`,
        component: 'Column',
        children: [
          `candidate-${candidate.id}-name`,
          `candidate-${candidate.id}-role`,
          `candidate-${candidate.id}-experience`,
          `candidate-${candidate.id}-summary`,
        ],
      },
      {
        id: `candidate-${candidate.id}-name`,
        component: 'Text',
        text: path(`/candidates/${index}/name`),
        variant: 'h3',
      },
      {
        id: `candidate-${candidate.id}-role`,
        component: 'Text',
        text: path(`/candidates/${index}/currentRole`),
      },
      {
        id: `candidate-${candidate.id}-experience`,
        component: 'Text',
        text: path(`/candidates/${index}/experience`),
      },
      {
        id: `candidate-${candidate.id}-summary`,
        component: 'Text',
        text: path(`/candidates/${index}/summary`),
      },
      {
        id: `candidate-${candidate.id}-recommendation-card`,
        component: 'Card',
        child: `candidate-${candidate.id}-recommendation-column`,
      },
      {
        id: `candidate-${candidate.id}-recommendation-column`,
        component: 'Column',
        children: [`candidate-${candidate.id}-recommendation-title`, `candidate-${candidate.id}-recommendation-body`],
      },
      {
        id: `candidate-${candidate.id}-recommendation-title`,
        component: 'Text',
        text: literalString('Recommendation'),
        variant: 'h2',
      },
      {
        id: `candidate-${candidate.id}-recommendation-body`,
        component: 'Text',
        text: path(`/candidates/${index}/recommendation`),
      },
      {
        id: `candidate-${candidate.id}-strengths-card`,
        component: 'Card',
        child: `candidate-${candidate.id}-strengths-column`,
      },
      {
        id: `candidate-${candidate.id}-strengths-column`,
        component: 'Column',
        children: [`candidate-${candidate.id}-strengths-title`, ...strengthsIds],
      },
      {
        id: `candidate-${candidate.id}-strengths-title`,
        component: 'Text',
        text: literalString('Strengths'),
        variant: 'h2',
      },
      ...candidate.strengths.map((_, itemIndex) => ({
        id: `candidate-${candidate.id}-strength-${itemIndex}`,
        component: 'Text',
        text: path(`/candidates/${index}/strengths/${itemIndex}`),
      })),
      {
        id: `candidate-${candidate.id}-concerns-card`,
        component: 'Card',
        child: `candidate-${candidate.id}-concerns-column`,
      },
      {
        id: `candidate-${candidate.id}-concerns-column`,
        component: 'Column',
        children: [`candidate-${candidate.id}-concerns-title`, ...concernsIds],
      },
      {
        id: `candidate-${candidate.id}-concerns-title`,
        component: 'Text',
        text: literalString('Concerns'),
        variant: 'h2',
      },
      ...candidate.concerns.map((_, itemIndex) => ({
        id: `candidate-${candidate.id}-concern-${itemIndex}`,
        component: 'Text',
        text: path(`/candidates/${index}/concerns/${itemIndex}`),
      })),
      {
        id: `candidate-${candidate.id}-focus-card`,
        component: 'Card',
        child: `candidate-${candidate.id}-focus-column`,
      },
      {
        id: `candidate-${candidate.id}-focus-column`,
        component: 'Column',
        children: [`candidate-${candidate.id}-focus-title`, ...interviewFocusIds],
      },
      {
        id: `candidate-${candidate.id}-focus-title`,
        component: 'Text',
        text: literalString('Interview focus'),
        variant: 'h2',
      },
      ...candidate.interviewFocus.map((_, itemIndex) => ({
        id: `candidate-${candidate.id}-focus-${itemIndex}`,
        component: 'Text',
        text: path(`/candidates/${index}/interviewFocus/${itemIndex}`),
      })),
    ];
  });

  const criteriaIds = intent.reviewCriteria.map((_, index) => `criteria-${index}`);

  const components = [
    {
      id: 'root',
      component: 'Column',
      children: [
        'header-card',
        'role-details-card',
        'criteria-card',
        'candidate-section-title',
        'candidate-tabs',
        'actions-row',
      ],
    },
    {
      id: 'header-card',
      component: 'Card',
      child: 'header-column',
    },
    {
      id: 'header-column',
      component: 'Column',
      children: ['title', 'role-summary'],
    },
    {
      id: 'title',
      component: 'Text',
      text: literalString(headingString(intent.title)),
      variant: 'h1',
    },
    {
      id: 'role-summary',
      component: 'Text',
      text: literalString(`${intent.role.team} / ${intent.role.level} / ${intent.role.location}`),
    },
    {
      id: 'role-details-card',
      component: 'Card',
      child: 'role-details-column',
    },
    {
      id: 'role-details-column',
      component: 'Column',
      children: ['role-details-title', 'role-title', 'role-team', 'role-level', 'role-location', 'role-hiring-goal'],
    },
    {
      id: 'role-details-title',
      component: 'Text',
      text: literalString('Role details'),
      variant: 'h2',
    },
    {
      id: 'role-title',
      component: 'TextField',
      label: literalString('Role title'),
      value: path('/role/title'),
    },
    {
      id: 'role-team',
      component: 'TextField',
      label: literalString('Team'),
      value: path('/role/team'),
    },
    {
      id: 'role-level',
      component: 'TextField',
      label: literalString('Level'),
      value: path('/role/level'),
    },
    {
      id: 'role-location',
      component: 'TextField',
      label: literalString('Location'),
      value: path('/role/location'),
    },
    {
      id: 'role-hiring-goal',
      component: 'Text',
      text: path('/role/hiringGoal'),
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
      text: literalString('Review criteria'),
      variant: 'h2',
    },
    ...intent.reviewCriteria.map((_, index) => ({
      id: `criteria-${index}`,
      component: 'Text',
      text: path(`/role/reviewCriteria/${index}`),
    })),
    {
      id: 'candidate-section-title',
      component: 'Text',
      text: literalString('Candidates'),
      variant: 'h2',
    },
    {
      id: 'candidate-tabs',
      component: 'Tabs',
      tabs: candidates.map((candidate) => ({
        title: literalString(candidate.name),
        child: `candidate-${candidate.id}-pane`,
      })),
    },
    ...candidatePanes,
    {
      id: 'actions-row',
      component: 'Row',
      children: actionIds,
      align: 'center',
    },
    ...intent.primaryActions.map((action) => ({
      id: `candidate-action-${action.id}`,
      component: 'Button',
      child: `candidate-action-${action.id}-label`,
      variant: action.id === intent.primaryActions[0]?.id ? 'primary' : secondaryActionVariant(options),
      action: {
        event: {
          name: action.id,
          context: {
            role: path('/role'),
            candidates: path('/candidates'),
          },
        },
      },
    })),
    ...intent.primaryActions.map((action) => ({
      id: `candidate-action-${action.id}-label`,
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
        path: '/role',
        value: {
          ...intent.role,
          reviewCriteria: intent.reviewCriteria,
        },
      },
    },
    {
      version: 'v0.9',
      updateDataModel: {
        surfaceId,
        path: '/candidates',
        value: candidates,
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

export function collectCandidateReviewA2uiComponentIds(messages: A2uiMessage[]): string[] {
  return messages.flatMap((message) => {
    const update = message.updateComponents as { components?: Array<{ id: string }> } | undefined;
    return update?.components?.map((component) => component.id) ?? [];
  });
}

export const candidateReviewSurfaceId = surfaceId;
