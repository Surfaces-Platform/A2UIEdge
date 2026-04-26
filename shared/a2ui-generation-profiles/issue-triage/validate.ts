import type { IssueTriageUiIntent } from '../../issueTriageIntent';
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
  IssueTriageA2uiGenerationProfile,
} from '../core/types';

export function validateIssueTriageIntentAgainstProfile(
  intent: IssueTriageUiIntent | JsonRecord | null | undefined,
  profile: IssueTriageA2uiGenerationProfile,
  runtimeContext: JsonRecord = {},
): A2uiGenerationProfileValidation {
  const issues: A2uiGenerationProfileIssue[] = [];

  addProfileCoverageIssues(profile, issues);
  addRuntimeBudgetIssues(profile.runtime_budget.ajkit_hot_path_calls, runtimeContext, issues);

  if (!intent || !isRecord(intent)) {
    issues.push({
      code: 'missing_intent',
      severity: 'fail',
      message: 'Issue triage intent is required.',
    });
    return createValidation('intent', issues);
  }

  const intentRecord = intent as JsonRecord;
  const triage = readRecord(intentRecord.triage);

  for (const field of ['title', 'summary']) {
    if (!(field in intentRecord) || isBlank(intentRecord[field])) {
      issues.push({
        code: 'missing_triage_field',
        severity: 'fail',
        message: `Issue triage intent must include ${field}.`,
      });
    }
  }

  for (const field of profile.data_rules.required_triage_fields) {
    if (!triage || !(field in triage) || isBlank(triage[field])) {
      issues.push({
        code: 'missing_triage_context_field',
        severity: 'fail',
        message: `Issue triage intent must include triage.${field}.`,
      });
    }
  }

  const criteria = Array.isArray(intentRecord.triageCriteria)
    ? intentRecord.triageCriteria.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    : [];
  if (criteria.length < profile.data_rules.min_triage_criteria) {
    issues.push({
      code: 'too_few_triage_criteria',
      severity: 'fail',
      message: `Issue triage intent includes ${criteria.length} criteria; minimum is ${profile.data_rules.min_triage_criteria}.`,
    });
  }
  if (criteria.length > profile.data_rules.max_triage_criteria) {
    issues.push({
      code: 'too_many_triage_criteria',
      severity: 'fail',
      message: `Issue triage intent includes ${criteria.length} criteria; maximum is ${profile.data_rules.max_triage_criteria}.`,
    });
  }

  const issueItems = Array.isArray(intentRecord.issues) ? intentRecord.issues.filter(isRecord) : [];
  if (issueItems.length < profile.layout_rules.min_issues) {
    issues.push({
      code: 'too_few_issues',
      severity: 'fail',
      message: `Issue triage intent includes ${issueItems.length} issues; minimum is ${profile.layout_rules.min_issues}.`,
    });
  }
  if (issueItems.length > profile.layout_rules.max_issues) {
    issues.push({
      code: 'too_many_issues',
      severity: 'fail',
      message: `Issue triage intent includes ${issueItems.length} issues; maximum is ${profile.layout_rules.max_issues}.`,
    });
  }

  issueItems.forEach((issue, index) => {
    for (const field of profile.data_rules.required_issue_fields) {
      if (!(field in issue) || isBlank(issue[field])) {
        issues.push({
          code: 'missing_issue_field',
          severity: 'fail',
          message: `Issue ${index + 1} must include ${field}.`,
        });
      }
    }

    const reproSteps = Array.isArray(issue.reproSteps) ? issue.reproSteps.filter((item) => !isBlank(item)) : [];
    const evidenceItems = Array.isArray(issue.evidence) ? issue.evidence.filter((item) => !isBlank(item)) : [];

    if (reproSteps.length < profile.data_rules.min_repro_steps_per_issue) {
      issues.push({
        code: 'too_few_repro_steps',
        severity: 'fail',
        message: `Issue ${index + 1} includes ${reproSteps.length} repro steps; minimum is ${profile.data_rules.min_repro_steps_per_issue}.`,
      });
    }
    if (reproSteps.length > profile.data_rules.max_repro_steps_per_issue) {
      issues.push({
        code: 'too_many_repro_steps',
        severity: 'fail',
        message: `Issue ${index + 1} includes ${reproSteps.length} repro steps; maximum is ${profile.data_rules.max_repro_steps_per_issue}.`,
      });
    }
    if (evidenceItems.length < profile.data_rules.min_evidence_items_per_issue) {
      issues.push({
        code: 'too_few_evidence_items',
        severity: 'fail',
        message: `Issue ${index + 1} includes ${evidenceItems.length} evidence items; minimum is ${profile.data_rules.min_evidence_items_per_issue}.`,
      });
    }
    if (evidenceItems.length > profile.data_rules.max_evidence_items_per_issue) {
      issues.push({
        code: 'too_many_evidence_items',
        severity: 'fail',
        message: `Issue ${index + 1} includes ${evidenceItems.length} evidence items; maximum is ${profile.data_rules.max_evidence_items_per_issue}.`,
      });
    }
  });

  const actions = Array.isArray(intentRecord.primaryActions) ? intentRecord.primaryActions.filter(isRecord) : [];
  if (actions.length === 0) {
    issues.push({
      code: 'missing_primary_actions',
      severity: 'fail',
      message: 'Issue triage intent must include at least one primary action.',
    });
  }
  if (actions.length > profile.layout_rules.max_primary_actions) {
    issues.push({
      code: 'too_many_primary_actions',
      severity: 'fail',
      message: `Issue triage intent includes ${actions.length} primary actions; budget is ${profile.layout_rules.max_primary_actions}.`,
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
        message: `Issue triage action ${id || '(missing id)'} is not approved by the generation profile.`,
      });
    }

    if (label.trim().length === 0) {
      issues.push({
        code: 'missing_action_label',
        severity: 'fail',
        message: `Issue triage action ${id || '(missing id)'} must include visible button text.`,
      });
    }
  }

  return createValidation('intent', issues);
}

export function validateIssueTriageMessagesAgainstProfile(
  messages: JsonRecord[] | null | undefined,
  profile: IssueTriageA2uiGenerationProfile,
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

  const issueTabs = componentsById.get('issue-tabs');
  if (!issueTabs || issueTabs.component !== 'Tabs') {
    issues.push({
      code: 'missing_issue_tabs',
      severity: 'fail',
      message: 'A2UI messages must include a Tabs component for issue navigation.',
    });
  }

  const issuePanes = components.filter(
    (component) =>
      typeof component.id === 'string' &&
      component.id.startsWith('issue-') &&
      component.id.endsWith('-pane'),
  );
  if (issuePanes.length < profile.layout_rules.min_issues) {
    issues.push({
      code: 'too_few_issue_panes',
      severity: 'fail',
      message: `A2UI messages emit ${issuePanes.length} issue panes; minimum is ${profile.layout_rules.min_issues}.`,
    });
  }
  if (issuePanes.length > profile.layout_rules.max_issues) {
    issues.push({
      code: 'too_many_issue_panes',
      severity: 'fail',
      message: `A2UI messages emit ${issuePanes.length} issue panes; maximum is ${profile.layout_rules.max_issues}.`,
    });
  }

  const recommendationCards = components.filter(
    (component) =>
      typeof component.id === 'string' &&
      component.id.endsWith('-recommendation-card') &&
      component.component === 'Card',
  );
  if (recommendationCards.length < profile.layout_rules.min_issues) {
    issues.push({
      code: 'missing_issue_recommendations',
      severity: 'fail',
      message: 'A2UI messages must include a recommendation area for each issue.',
    });
  }

  const criteriaItems = components.filter(
    (component) => typeof component.id === 'string' && /^triage-criteria-\d+$/.test(component.id),
  );
  if (criteriaItems.length < profile.data_rules.min_triage_criteria) {
    issues.push({
      code: 'too_few_triage_criteria_components',
      severity: 'fail',
      message: `A2UI messages emit ${criteriaItems.length} triage criteria entries; minimum is ${profile.data_rules.min_triage_criteria}.`,
    });
  }
  if (criteriaItems.length > profile.data_rules.max_triage_criteria) {
    issues.push({
      code: 'too_many_triage_criteria_components',
      severity: 'fail',
      message: `A2UI messages emit ${criteriaItems.length} triage criteria entries; maximum is ${profile.data_rules.max_triage_criteria}.`,
    });
  }

  for (const issuePane of issuePanes) {
    const issueId = String(issuePane.id).replace(/^issue-/, '').replace(/-pane$/, '');
    const reproItems = components.filter(
      (component) =>
        typeof component.id === 'string' &&
        new RegExp(`^issue-${issueId}-repro-\\d+$`).test(component.id),
    );
    const evidenceItems = components.filter(
      (component) =>
        typeof component.id === 'string' &&
        new RegExp(`^issue-${issueId}-evidence-\\d+$`).test(component.id),
    );

    if (reproItems.length < profile.data_rules.min_repro_steps_per_issue) {
      issues.push({
        code: 'too_few_repro_step_components',
        severity: 'fail',
        message: `A2UI pane ${String(issuePane.id)} emits ${reproItems.length} repro steps; minimum is ${profile.data_rules.min_repro_steps_per_issue}.`,
      });
    }
    if (reproItems.length > profile.data_rules.max_repro_steps_per_issue) {
      issues.push({
        code: 'too_many_repro_step_components',
        severity: 'fail',
        message: `A2UI pane ${String(issuePane.id)} emits ${reproItems.length} repro steps; maximum is ${profile.data_rules.max_repro_steps_per_issue}.`,
      });
    }
    if (evidenceItems.length < profile.data_rules.min_evidence_items_per_issue) {
      issues.push({
        code: 'too_few_evidence_components',
        severity: 'fail',
        message: `A2UI pane ${String(issuePane.id)} emits ${evidenceItems.length} evidence items; minimum is ${profile.data_rules.min_evidence_items_per_issue}.`,
      });
    }
    if (evidenceItems.length > profile.data_rules.max_evidence_items_per_issue) {
      issues.push({
        code: 'too_many_evidence_components',
        severity: 'fail',
        message: `A2UI pane ${String(issuePane.id)} emits ${evidenceItems.length} evidence items; maximum is ${profile.data_rules.max_evidence_items_per_issue}.`,
      });
    }
  }

  const actionButtons = components.filter(
    (component) =>
      typeof component.id === 'string' &&
      component.id.startsWith('issue-action-') &&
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
  for (const path of ['/triage', '/issues']) {
    if (!dataPaths.has(path)) {
      issues.push({
        code: 'missing_data_model_path',
        severity: 'fail',
        message: `A2UI messages must update data model path ${path}.`,
      });
    }
  }

  const boundPaths = collectBoundDataPaths(components);
  for (const path of profile.data_rules.required_data_paths.filter((value) => value !== '/triage' && value !== '/issues')) {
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

  const tabs = readRecord(issueTabs);
  const tabItems = Array.isArray(tabs?.tabs) ? tabs.tabs.filter(isRecord) : [];
  if (tabItems.length < profile.layout_rules.min_issues || tabItems.length > profile.layout_rules.max_issues) {
    issues.push({
      code: 'invalid_tabs_count',
      severity: 'fail',
      message: `A2UI tabs emit ${tabItems.length} issue labels; expected between ${profile.layout_rules.min_issues} and ${profile.layout_rules.max_issues}.`,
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
      message: 'A2UI issue tabs must expose visible labels.',
    });
  }

  if (!components.some((component) => component.component === 'Text' && component.variant === 'h1')) {
    issues.push({
      code: 'missing_h1_title',
      severity: 'fail',
      message: 'A2UI messages must include one visible h1 title.',
    });
  }

  for (const headingId of ['triage-details-title', 'criteria-title', 'issues-title']) {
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
  profile: IssueTriageA2uiGenerationProfile,
  issues: A2uiGenerationProfileIssue[],
) {
  if (profile.kind !== 'a2ui_generation_profile') {
    issues.push({
      code: 'invalid_profile_kind',
      severity: 'fail',
      message: 'Profile kind must be a2ui_generation_profile.',
    });
  }

  if (profile.surface_domain !== 'issue-triage') {
    issues.push({
      code: 'unsupported_surface_domain',
      severity: 'fail',
      message: 'This validator supports issue-triage generation profiles.',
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
