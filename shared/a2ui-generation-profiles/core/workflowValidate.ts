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
} from './helpers';
import type {
  A2uiGenerationProfileIssue,
  A2uiGenerationProfileValidation,
  EventOpsA2uiGenerationProfile,
  HomeProjectA2uiGenerationProfile,
  LessonPlanA2uiGenerationProfile,
} from './types';

type WorkflowSurfaceProfile =
  | EventOpsA2uiGenerationProfile
  | LessonPlanA2uiGenerationProfile
  | HomeProjectA2uiGenerationProfile;

export type WorkflowValidationConfig = {
  surfaceDomain: WorkflowSurfaceProfile['surface_domain'];
  surfaceLabel: string;
  contextKey: string;
  itemsKey: string;
  criteriaKey: string;
};

export function validateWorkflowIntentAgainstProfile(
  intent: JsonRecord | null | undefined,
  profile: WorkflowSurfaceProfile,
  config: WorkflowValidationConfig,
  runtimeContext: JsonRecord = {},
): A2uiGenerationProfileValidation {
  const issues: A2uiGenerationProfileIssue[] = [];

  addWorkflowProfileCoverageIssues(profile, config, issues);
  addRuntimeBudgetIssues(profile.runtime_budget.ajkit_hot_path_calls, runtimeContext, issues);

  if (!intent || !isRecord(intent)) {
    issues.push({
      code: 'missing_intent',
      severity: 'fail',
      message: `${config.surfaceLabel} intent is required.`,
    });
    return createValidation('intent', issues);
  }

  for (const field of ['title', 'summary']) {
    if (!(field in intent) || isBlank(intent[field])) {
      issues.push({
        code: 'missing_workflow_field',
        severity: 'fail',
        message: `${config.surfaceLabel} intent must include ${field}.`,
      });
    }
  }

  const context = readRecord(intent[config.contextKey]);
  for (const field of profile.data_rules.required_context_fields) {
    if (!context || !(field in context) || isBlank(context[field])) {
      issues.push({
        code: 'missing_context_field',
        severity: 'fail',
        message: `${config.surfaceLabel} intent must include ${config.contextKey}.${field}.`,
      });
    }
  }

  const criteriaValue = intent[config.criteriaKey];
  const criteria = Array.isArray(criteriaValue)
    ? criteriaValue.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    : [];
  if (criteria.length < profile.data_rules.min_criteria) {
    issues.push({
      code: 'too_few_criteria',
      severity: 'fail',
      message: `${config.surfaceLabel} intent includes ${criteria.length} criteria; minimum is ${profile.data_rules.min_criteria}.`,
    });
  }
  if (criteria.length > profile.data_rules.max_criteria) {
    issues.push({
      code: 'too_many_criteria',
      severity: 'fail',
      message: `${config.surfaceLabel} intent includes ${criteria.length} criteria; maximum is ${profile.data_rules.max_criteria}.`,
    });
  }

  const itemsValue = intent[config.itemsKey];
  const items = Array.isArray(itemsValue) ? itemsValue.filter(isRecord) : [];
  if (items.length < profile.layout_rules.min_items) {
    issues.push({
      code: 'too_few_items',
      severity: 'fail',
      message: `${config.surfaceLabel} intent includes ${items.length} items; minimum is ${profile.layout_rules.min_items}.`,
    });
  }
  if (items.length > profile.layout_rules.max_items) {
    issues.push({
      code: 'too_many_items',
      severity: 'fail',
      message: `${config.surfaceLabel} intent includes ${items.length} items; maximum is ${profile.layout_rules.max_items}.`,
    });
  }

  items.forEach((item, index) => {
    for (const field of profile.data_rules.required_item_fields) {
      if (!(field in item) || isBlank(item[field])) {
        issues.push({
          code: 'missing_item_field',
          severity: 'fail',
          message: `${config.surfaceLabel} item ${index + 1} must include ${field}.`,
        });
      }
    }

    const details = readStringArray(item.details).length > 0
      ? readStringArray(item.details)
      : readStringArray(item.dependencies).length > 0
        ? readStringArray(item.dependencies)
        : readStringArray(item.materials);
    const supports = readStringArray(item.supports).length > 0
      ? readStringArray(item.supports)
      : readStringArray(item.risks).length > 0
        ? readStringArray(item.risks)
        : readStringArray(item.accessibilitySupports);

    if (details.length < profile.data_rules.min_details_per_item) {
      issues.push({
        code: 'too_few_item_details',
        severity: 'fail',
        message: `${config.surfaceLabel} item ${index + 1} includes ${details.length} detail entries; minimum is ${profile.data_rules.min_details_per_item}.`,
      });
    }
    if (details.length > profile.data_rules.max_details_per_item) {
      issues.push({
        code: 'too_many_item_details',
        severity: 'fail',
        message: `${config.surfaceLabel} item ${index + 1} includes ${details.length} detail entries; maximum is ${profile.data_rules.max_details_per_item}.`,
      });
    }
    if (supports.length < profile.data_rules.min_supports_per_item) {
      issues.push({
        code: 'too_few_item_supports',
        severity: 'fail',
        message: `${config.surfaceLabel} item ${index + 1} includes ${supports.length} support entries; minimum is ${profile.data_rules.min_supports_per_item}.`,
      });
    }
    if (supports.length > profile.data_rules.max_supports_per_item) {
      issues.push({
        code: 'too_many_item_supports',
        severity: 'fail',
        message: `${config.surfaceLabel} item ${index + 1} includes ${supports.length} support entries; maximum is ${profile.data_rules.max_supports_per_item}.`,
      });
    }
  });

  const actions = Array.isArray(intent.primaryActions) ? intent.primaryActions.filter(isRecord) : [];
  if (actions.length === 0) {
    issues.push({
      code: 'missing_primary_actions',
      severity: 'fail',
      message: `${config.surfaceLabel} intent must include at least one primary action.`,
    });
  }
  if (actions.length > profile.layout_rules.max_primary_actions) {
    issues.push({
      code: 'too_many_primary_actions',
      severity: 'fail',
      message: `${config.surfaceLabel} intent includes ${actions.length} primary actions; budget is ${profile.layout_rules.max_primary_actions}.`,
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
        message: `${config.surfaceLabel} action ${id || '(missing id)'} is not approved by the generation profile.`,
      });
    }
    if (label.trim().length === 0) {
      issues.push({
        code: 'missing_action_label',
        severity: 'fail',
        message: `${config.surfaceLabel} action ${id || '(missing id)'} must include visible button text.`,
      });
    }
  }

  return createValidation('intent', issues);
}

export function validateWorkflowMessagesAgainstProfile(
  messages: JsonRecord[] | null | undefined,
  profile: WorkflowSurfaceProfile,
  config: WorkflowValidationConfig,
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

  addWorkflowProfileCoverageIssues(profile, config, issues);
  addRuntimeBudgetIssues(profile.runtime_budget.ajkit_hot_path_calls, runtimeContext, issues);

  if (nextMessages.length === 0) {
    issues.push({ code: 'missing_messages', severity: 'fail', message: 'A2UI messages are required.' });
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

  const itemTabs = componentsById.get('item-tabs');
  if (!itemTabs || itemTabs.component !== 'Tabs') {
    issues.push({
      code: 'missing_item_tabs',
      severity: 'fail',
      message: `A2UI messages must include Tabs for ${config.surfaceLabel} item navigation.`,
    });
  }

  const itemPanes = components.filter(
    (component) => typeof component.id === 'string' && component.id.startsWith('item-') && component.id.endsWith('-pane'),
  );
  if (itemPanes.length < profile.layout_rules.min_items || itemPanes.length > profile.layout_rules.max_items) {
    issues.push({
      code: 'invalid_item_pane_count',
      severity: 'fail',
      message: `A2UI messages emit ${itemPanes.length} item panes; expected between ${profile.layout_rules.min_items} and ${profile.layout_rules.max_items}.`,
    });
  }

  const criteriaItems = components.filter(
    (component) => typeof component.id === 'string' && /^criteria-\d+$/.test(component.id),
  );
  if (criteriaItems.length < profile.data_rules.min_criteria || criteriaItems.length > profile.data_rules.max_criteria) {
    issues.push({
      code: 'invalid_criteria_count',
      severity: 'fail',
      message: `A2UI messages emit ${criteriaItems.length} criteria; expected between ${profile.data_rules.min_criteria} and ${profile.data_rules.max_criteria}.`,
    });
  }

  const actionButtons = components.filter(
    (component) =>
      typeof component.id === 'string' &&
      component.id.startsWith('action-') &&
      component.component === 'Button',
  );
  if (actionButtons.length > profile.layout_rules.max_primary_actions) {
    issues.push({
      code: 'too_many_action_buttons',
      severity: 'fail',
      message: `A2UI messages emit ${actionButtons.length} action buttons; budget is ${profile.layout_rules.max_primary_actions}.`,
    });
  }

  const dataPaths = collectDataModelPaths(nextMessages);
  for (const path of [profile.data_rules.context_path, profile.data_rules.items_path]) {
    if (!dataPaths.has(path)) {
      issues.push({
        code: 'missing_data_model_path',
        severity: 'fail',
        message: `A2UI messages must update data model path ${path}.`,
      });
    }
  }

  const boundPaths = collectBoundDataPaths(components);
  for (const path of profile.data_rules.required_data_paths.filter(
    (value) => value !== profile.data_rules.context_path && value !== profile.data_rules.items_path,
  )) {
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

  if (!components.some((component) => component.component === 'Text' && component.variant === 'h1')) {
    issues.push({
      code: 'missing_h1_title',
      severity: 'fail',
      message: 'A2UI messages must include one visible h1 title.',
    });
  }
  for (const headingId of ['context-details-title', 'criteria-title', 'items-title']) {
    if (!components.some((component) => component.id === headingId && component.variant === 'h2')) {
      issues.push({
        code: 'missing_h2_heading',
        severity: 'fail',
        message: `A2UI messages must include h2 heading ${headingId}.`,
      });
    }
  }

  return createValidation('messages', issues);
}

function addWorkflowProfileCoverageIssues(
  profile: WorkflowSurfaceProfile,
  config: WorkflowValidationConfig,
  issues: A2uiGenerationProfileIssue[],
) {
  if (profile.kind !== 'a2ui_generation_profile') {
    issues.push({ code: 'invalid_profile_kind', severity: 'fail', message: 'Profile kind must be a2ui_generation_profile.' });
  }
  if (profile.surface_domain !== config.surfaceDomain) {
    issues.push({
      code: 'unsupported_surface_domain',
      severity: 'fail',
      message: `This validator supports ${config.surfaceDomain} generation profiles.`,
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

function readStringArray(value: unknown) {
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
    : [];
}
