import type { GenerationProfileSurface } from './a2ui-generation-profiles/core/types';

export const productExperiments = [
  'restaurant',
  'travel',
  'candidate-review',
  'issue-triage',
  'event-ops',
  'lesson-plan',
  'home-project',
] as const satisfies readonly GenerationProfileSurface[];

export type ProductExperiment = (typeof productExperiments)[number];

export type A2uiSurfaceActionContract = {
  id: string;
  label: string;
};

export const a2uiSurfaceActionContracts: Record<ProductExperiment, A2uiSurfaceActionContract[]> = {
  restaurant: [
    { id: 'confirm-reservation', label: 'Confirm reservation' },
    { id: 'refine-search', label: 'Refine search' },
  ],
  travel: [
    { id: 'save-itinerary', label: 'Save itinerary' },
    { id: 'refine-budget', label: 'Refine budget' },
    { id: 'swap-activity', label: 'Swap activity' },
  ],
  'candidate-review': [
    { id: 'advance-candidate', label: 'Advance candidate' },
    { id: 'schedule-panel', label: 'Schedule panel' },
    { id: 'request-more-signal', label: 'Request more signal' },
  ],
  'issue-triage': [
    { id: 'assign-owner', label: 'Assign owner' },
    { id: 'prioritize-fix', label: 'Prioritize fix' },
    { id: 'request-more-info', label: 'Request more info' },
  ],
  'event-ops': [
    { id: 'assign-shift', label: 'Assign shift' },
    { id: 'adjust-runbook', label: 'Adjust runbook' },
    { id: 'flag-event-risk', label: 'Flag event risk' },
  ],
  'lesson-plan': [
    { id: 'adapt-difficulty', label: 'Adapt difficulty' },
    { id: 'create-materials', label: 'Create materials' },
    { id: 'plan-assessment', label: 'Plan assessment' },
  ],
  'home-project': [
    { id: 'revise-scope', label: 'Revise scope' },
    { id: 'build-materials-list', label: 'Build materials list' },
    { id: 'schedule-steps', label: 'Schedule steps' },
  ],
};

export function getA2uiSurfaceActionIds(experiment: string) {
  return isProductExperiment(experiment)
    ? a2uiSurfaceActionContracts[experiment].map((action) => action.id)
    : undefined;
}

export function getA2uiSurfaceActionLabels(experiment: ProductExperiment) {
  return Object.fromEntries(
    a2uiSurfaceActionContracts[experiment].map((action) => [action.id, action.label]),
  ) as Record<string, string>;
}

export function getA2uiSurfaceActions(experiment: ProductExperiment) {
  return [...a2uiSurfaceActionContracts[experiment]];
}

export function isProductExperiment(value: unknown): value is ProductExperiment {
  return productExperiments.includes(value as ProductExperiment);
}
