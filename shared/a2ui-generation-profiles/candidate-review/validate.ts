import type { CandidateReviewUiIntent } from '../../candidateReviewIntent';
import {
  addRuntimeBudgetIssues,
  addVisualRuleIssues,
  collectBoundDataPaths,
  collectDataModelPaths,
  collectVisibleTextById,
  createValidation,
  isBlank,
  isRecord,
  readRecord,
  readUpdateComponents,
  type JsonRecord,
} from '../core/helpers';
import type {
  A2uiGenerationProfileIssue,
  A2uiGenerationProfileValidation,
  CandidateReviewA2uiGenerationProfile,
} from '../core/types';

export function validateCandidateReviewIntentAgainstProfile(
  intent: CandidateReviewUiIntent | JsonRecord | null | undefined,
  profile: CandidateReviewA2uiGenerationProfile,
  runtimeContext: JsonRecord = {},
): A2uiGenerationProfileValidation {
  const issues: A2uiGenerationProfileIssue[] = [];

  addProfileCoverageIssues(profile, issues);
  addRuntimeBudgetIssues(profile.runtime_budget.ajkit_hot_path_calls, runtimeContext, issues);

  if (!intent || !isRecord(intent)) {
    issues.push({
      code: 'missing_intent',
      severity: 'fail',
      message: 'Candidate review intent is required.',
    });
    return createValidation('intent', issues);
  }

  const intentRecord = intent as JsonRecord;
  const role = readRecord(intentRecord.role);

  if (!role) {
    issues.push({
      code: 'missing_role',
      severity: 'fail',
      message: 'Candidate review intent must include role context.',
    });
  }

  for (const field of profile.data_rules.required_role_fields) {
    if (!role || !(field in role) || isBlank(role[field])) {
      issues.push({
        code: 'missing_role_field',
        severity: 'fail',
        message: `Candidate review intent must include role.${field}.`,
      });
    }
  }

  const reviewCriteria = Array.isArray(intentRecord.reviewCriteria)
    ? intentRecord.reviewCriteria.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    : [];
  if (reviewCriteria.length < profile.data_rules.min_review_criteria) {
    issues.push({
      code: 'too_few_review_criteria',
      severity: 'fail',
      message: `Candidate review intent includes ${reviewCriteria.length} criteria; minimum is ${profile.data_rules.min_review_criteria}.`,
    });
  }
  if (reviewCriteria.length > profile.data_rules.max_review_criteria) {
    issues.push({
      code: 'too_many_review_criteria',
      severity: 'fail',
      message: `Candidate review intent includes ${reviewCriteria.length} criteria; maximum is ${profile.data_rules.max_review_criteria}.`,
    });
  }

  const candidates = Array.isArray(intentRecord.candidates) ? intentRecord.candidates.filter(isRecord) : [];
  if (candidates.length < profile.layout_rules.min_candidates) {
    issues.push({
      code: 'too_few_candidates',
      severity: 'fail',
      message: `Candidate review intent includes ${candidates.length} candidates; minimum is ${profile.layout_rules.min_candidates}.`,
    });
  }
  if (candidates.length > profile.layout_rules.max_candidates) {
    issues.push({
      code: 'too_many_candidates',
      severity: 'fail',
      message: `Candidate review intent includes ${candidates.length} candidates; maximum is ${profile.layout_rules.max_candidates}.`,
    });
  }

  candidates.forEach((candidate, index) => {
    for (const field of profile.data_rules.required_candidate_fields) {
      if (!(field in candidate) || isBlank(candidate[field])) {
        issues.push({
          code: 'missing_candidate_field',
          severity: 'fail',
          message: `Candidate ${index + 1} must include ${field}.`,
        });
      }
    }

    const strengths = Array.isArray(candidate.strengths) ? candidate.strengths.filter((item) => !isBlank(item)) : [];
    const concerns = Array.isArray(candidate.concerns) ? candidate.concerns.filter((item) => !isBlank(item)) : [];
    const interviewFocus = Array.isArray(candidate.interviewFocus)
      ? candidate.interviewFocus.filter((item) => !isBlank(item))
      : [];

    if (strengths.length < profile.data_rules.min_strengths_per_candidate) {
      issues.push({
        code: 'too_few_strengths',
        severity: 'fail',
        message: `Candidate ${index + 1} includes ${strengths.length} strengths; minimum is ${profile.data_rules.min_strengths_per_candidate}.`,
      });
    }
    if (strengths.length > profile.data_rules.max_strengths_per_candidate) {
      issues.push({
        code: 'too_many_strengths',
        severity: 'fail',
        message: `Candidate ${index + 1} includes ${strengths.length} strengths; maximum is ${profile.data_rules.max_strengths_per_candidate}.`,
      });
    }
    if (concerns.length < profile.data_rules.min_concerns_per_candidate) {
      issues.push({
        code: 'too_few_concerns',
        severity: 'fail',
        message: `Candidate ${index + 1} includes ${concerns.length} concerns; minimum is ${profile.data_rules.min_concerns_per_candidate}.`,
      });
    }
    if (concerns.length > profile.data_rules.max_concerns_per_candidate) {
      issues.push({
        code: 'too_many_concerns',
        severity: 'fail',
        message: `Candidate ${index + 1} includes ${concerns.length} concerns; maximum is ${profile.data_rules.max_concerns_per_candidate}.`,
      });
    }
    if (interviewFocus.length < profile.data_rules.min_interview_focus_per_candidate) {
      issues.push({
        code: 'too_few_interview_focus_items',
        severity: 'fail',
        message: `Candidate ${index + 1} includes ${interviewFocus.length} interview focus items; minimum is ${profile.data_rules.min_interview_focus_per_candidate}.`,
      });
    }
    if (interviewFocus.length > profile.data_rules.max_interview_focus_per_candidate) {
      issues.push({
        code: 'too_many_interview_focus_items',
        severity: 'fail',
        message: `Candidate ${index + 1} includes ${interviewFocus.length} interview focus items; maximum is ${profile.data_rules.max_interview_focus_per_candidate}.`,
      });
    }
  });

  const actions = Array.isArray(intentRecord.primaryActions) ? intentRecord.primaryActions.filter(isRecord) : [];
  if (actions.length === 0) {
    issues.push({
      code: 'missing_primary_actions',
      severity: 'fail',
      message: 'Candidate review intent must include at least one primary action.',
    });
  }
  if (actions.length > profile.layout_rules.max_primary_actions) {
    issues.push({
      code: 'too_many_primary_actions',
      severity: 'fail',
      message: `Candidate review intent includes ${actions.length} primary actions; budget is ${profile.layout_rules.max_primary_actions}.`,
    });
  }

  const allowedEvents = new Set(profile.action_rules.allowed_event_ids);
  for (const action of actions) {
    const id = typeof action.id === 'string' ? action.id : '';
    const label = typeof action.label === 'string' ? action.label : '';

    if (!allowedEvents.has(id)) {
      issues.push({
        code: 'unknown_action_id',
        severity: 'fail',
        message: `Candidate review action ${id || '(missing id)'} is not approved by the generation profile.`,
      });
    }

    if (label.trim().length === 0) {
      issues.push({
        code: 'missing_action_label',
        severity: 'fail',
        message: `Candidate review action ${id || '(missing id)'} must include visible button text.`,
      });
    }
  }

  return createValidation('intent', issues);
}

export function validateCandidateReviewMessagesAgainstProfile(
  messages: JsonRecord[] | null | undefined,
  profile: CandidateReviewA2uiGenerationProfile,
  runtimeContext: JsonRecord = {},
): A2uiGenerationProfileValidation {
  const issues: A2uiGenerationProfileIssue[] = [];
  const nextMessages = Array.isArray(messages) ? messages : [];
  const updateComponents = readUpdateComponents(nextMessages);
  const components = updateComponents.flatMap((update) => update.components);
  const componentIds = new Set(
    components.map((component) => (typeof component.id === 'string' ? component.id : '')).filter(Boolean),
  );
  const componentsById = new Map(
    components
      .map((component) => [typeof component.id === 'string' ? component.id : '', component] as const)
      .filter(([id]) => Boolean(id)),
  );
  const textById = collectVisibleTextById(components);

  addProfileCoverageIssues(profile, issues);
  addRuntimeBudgetIssues(profile.runtime_budget.ajkit_hot_path_calls, runtimeContext, issues);

  if (nextMessages.length === 0) {
    issues.push({
      code: 'missing_messages',
      severity: 'fail',
      message: 'A2UI messages are required.',
    });
  }
  if (nextMessages.length > profile.runtime_budget.max_message_count) {
    issues.push({
      code: 'message_budget_exceeded',
      severity: 'fail',
      message: `Surface emits ${nextMessages.length} messages; budget is ${profile.runtime_budget.max_message_count}.`,
    });
  }
  if (components.length > profile.runtime_budget.max_surface_components) {
    issues.push({
      code: 'surface_component_budget_exceeded',
      severity: 'fail',
      message: `Surface emits ${components.length} components; budget is ${profile.runtime_budget.max_surface_components}.`,
    });
  }

  const allowedComponents = new Set(profile.allowed_a2ui_components);
  for (const component of components) {
    const componentName = typeof component.component === 'string' ? component.component : '';
    if (!allowedComponents.has(componentName)) {
      issues.push({
        code: 'unknown_surface_component',
        severity: 'fail',
        message: `A2UI message emits ${componentName || '(missing component)'}, which is not approved by the generation profile.`,
      });
    }
  }

  for (const id of profile.layout_rules.required_component_ids) {
    if (!componentIds.has(id)) {
      issues.push({
        code: 'missing_required_component',
        severity: 'fail',
        message: `A2UI messages must include required component ${id}.`,
      });
    }
  }

  const candidateTabs = componentsById.get('candidate-tabs');
  if (!candidateTabs || candidateTabs.component !== 'Tabs') {
    issues.push({
      code: 'missing_candidate_tabs',
      severity: 'fail',
      message: 'A2UI messages must include a Tabs component for candidate review navigation.',
    });
  }

  const candidatePanes = components.filter(
    (component) =>
      typeof component.id === 'string' &&
      component.id.startsWith('candidate-') &&
      component.id.endsWith('-pane'),
  );
  if (candidatePanes.length < profile.layout_rules.min_candidates) {
    issues.push({
      code: 'too_few_candidate_panes',
      severity: 'fail',
      message: `A2UI messages emit ${candidatePanes.length} candidate panes; minimum is ${profile.layout_rules.min_candidates}.`,
    });
  }
  if (candidatePanes.length > profile.layout_rules.max_candidates) {
    issues.push({
      code: 'too_many_candidate_panes',
      severity: 'fail',
      message: `A2UI messages emit ${candidatePanes.length} candidate panes; maximum is ${profile.layout_rules.max_candidates}.`,
    });
  }

  const recommendationCards = components.filter(
    (component) =>
      typeof component.id === 'string' &&
      component.id.endsWith('-recommendation-card') &&
      component.component === 'Card',
  );
  if (recommendationCards.length < profile.layout_rules.min_candidates) {
    issues.push({
      code: 'missing_candidate_recommendations',
      severity: 'fail',
      message: 'A2UI messages must include a recommendation area for each candidate.',
    });
  }

  const criteriaItems = components.filter(
    (component) => typeof component.id === 'string' && /^criteria-\d+$/.test(component.id),
  );
  if (criteriaItems.length < profile.data_rules.min_review_criteria) {
    issues.push({
      code: 'too_few_criteria_components',
      severity: 'fail',
      message: `A2UI messages emit ${criteriaItems.length} criteria entries; minimum is ${profile.data_rules.min_review_criteria}.`,
    });
  }
  if (criteriaItems.length > profile.data_rules.max_review_criteria) {
    issues.push({
      code: 'too_many_criteria_components',
      severity: 'fail',
      message: `A2UI messages emit ${criteriaItems.length} criteria entries; maximum is ${profile.data_rules.max_review_criteria}.`,
    });
  }

  const actionButtons = components.filter(
    (component) =>
      typeof component.id === 'string' &&
      component.id.startsWith('candidate-action-') &&
      component.component === 'Button',
  );
  if (actionButtons.length > profile.layout_rules.max_primary_actions) {
    issues.push({
      code: 'too_many_action_buttons',
      severity: 'fail',
      message: `A2UI messages emit ${actionButtons.length} primary action buttons; budget is ${profile.layout_rules.max_primary_actions}.`,
    });
  }

  const dataPaths = collectDataModelPaths(nextMessages);
  for (const path of ['/role', '/candidates']) {
    if (!dataPaths.has(path)) {
      issues.push({
        code: 'missing_data_model_path',
        severity: 'fail',
        message: `A2UI messages must update data model path ${path}.`,
      });
    }
  }

  const boundPaths = collectBoundDataPaths(components);
  for (const path of profile.data_rules.required_data_paths.filter((value) => value !== '/role' && value !== '/candidates')) {
    if (!boundPaths.has(path)) {
      issues.push({
        code: 'missing_bound_data_path',
        severity: 'fail',
        message: `A2UI components must bind required data path ${path}.`,
      });
    }
  }

  const allowedActionIds = new Set(profile.action_rules.allowed_event_ids);
  const requiredContextPaths = new Set(profile.action_rules.required_context_paths);
  for (const button of actionButtons) {
    const event = readRecord(readRecord(button.action)?.event);
    const eventName = typeof event?.name === 'string' ? event.name : '';
    const context = readRecord(event?.context);
    const contextPaths = new Set(
      Object.values(context ?? {})
        .filter(isRecord)
        .map((value) => (typeof value.path === 'string' ? value.path : ''))
        .filter(Boolean),
    );

    if (!allowedActionIds.has(eventName)) {
      issues.push({
        code: 'unknown_action_event',
        severity: 'fail',
        message: `A2UI action ${eventName || '(missing event)'} is not approved by the generation profile.`,
      });
    }

    for (const path of requiredContextPaths) {
      if (!contextPaths.has(path)) {
        issues.push({
          code: 'missing_action_context_path',
          severity: 'fail',
          message: `A2UI action ${eventName || '(missing event)'} must include context path ${path}.`,
        });
      }
    }

    const childId = typeof button.child === 'string' ? button.child : '';
    if (!childId || !textById.get(childId)?.trim()) {
      issues.push({
        code: 'missing_button_text',
        severity: 'fail',
        message: `A2UI action ${eventName || '(missing event)'} must resolve to visible button text.`,
      });
    }
  }

  const tabs = readRecord(candidateTabs);
  const tabItems = Array.isArray(tabs?.tabs) ? tabs.tabs.filter(isRecord) : [];
  if (tabItems.length < profile.layout_rules.min_candidates || tabItems.length > profile.layout_rules.max_candidates) {
    issues.push({
      code: 'invalid_tabs_count',
      severity: 'fail',
      message: `A2UI tabs emit ${tabItems.length} candidate labels; expected between ${profile.layout_rules.min_candidates} and ${profile.layout_rules.max_candidates}.`,
    });
  }

  if (
    tabItems.some((item) => {
      if (typeof item.title === 'string') {
        return item.title.trim().length === 0;
      }

      const titleBinding = readRecord(item.title);
      return typeof titleBinding?.path !== 'string';
    })
  ) {
    issues.push({
      code: 'missing_tab_title',
      severity: 'fail',
      message: 'A2UI candidate tabs must expose visible labels.',
    });
  }

  if (!components.some((component) => component.component === 'Text' && component.variant === 'h1')) {
    issues.push({
      code: 'missing_h1_title',
      severity: 'fail',
      message: 'A2UI messages must include one visible h1 title.',
    });
  }

  for (const headingId of ['role-details-title', 'criteria-title', 'candidate-section-title']) {
    if (!components.some((component) => component.id === headingId && component.variant === 'h2')) {
      issues.push({
        code: 'missing_h2_heading',
        severity: 'fail',
        message: `A2UI messages must include h2 heading ${headingId}.`,
      });
    }
  }

  if (
    !components.some(
      (component) =>
        typeof component.id === 'string' &&
        component.id.endsWith('-recommendation-title') &&
        component.variant === 'h2',
    )
  ) {
    issues.push({
      code: 'missing_recommendation_heading',
      severity: 'fail',
      message: 'A2UI messages must introduce recommendation areas with h2 headings.',
    });
  }

  return createValidation('messages', issues);
}

function addProfileCoverageIssues(
  profile: CandidateReviewA2uiGenerationProfile,
  issues: A2uiGenerationProfileIssue[],
) {
  if (profile.kind !== 'a2ui_generation_profile') {
    issues.push({
      code: 'invalid_profile_kind',
      severity: 'fail',
      message: 'Profile kind must be a2ui_generation_profile.',
    });
  }

  if (profile.surface_domain !== 'candidate-review') {
    issues.push({
      code: 'unsupported_surface_domain',
      severity: 'fail',
      message: 'This validator supports candidate-review generation profiles.',
    });
  }

  if (profile.allowed_a2ui_components.length === 0) {
    issues.push({
      code: 'missing_allowed_components',
      severity: 'fail',
      message: 'Generation profile must include allowed A2UI components.',
    });
  }

  if (profile.action_rules.allowed_event_ids.length === 0 || profile.action_rules.required_context_paths.length === 0) {
    issues.push({
      code: 'missing_action_rules',
      severity: 'fail',
      message: 'Generation profile must define approved actions and required context paths.',
    });
  }

  addVisualRuleIssues(profile.visual_rules, issues);
}
