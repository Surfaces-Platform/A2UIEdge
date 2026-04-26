import type { RestaurantUiIntent } from '../../restaurantIntent';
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
  RestaurantA2uiGenerationProfile,
} from '../core/types';

export function validateRestaurantIntentAgainstProfile(
  intent: RestaurantUiIntent | JsonRecord | null | undefined,
  profile: RestaurantA2uiGenerationProfile,
  runtimeContext: JsonRecord = {},
): A2uiGenerationProfileValidation {
  const issues: A2uiGenerationProfileIssue[] = [];

  addProfileCoverageIssues(profile, issues);
  addRuntimeBudgetIssues(profile.runtime_budget.ajkit_hot_path_calls, runtimeContext, issues);

  if (!intent || !isRecord(intent)) {
    issues.push({
      code: 'missing_intent',
      severity: 'fail',
      message: 'Restaurant intent is required.',
    });
    return createValidation('intent', issues);
  }

  const intentRecord = intent as JsonRecord;

  for (const field of ['title', 'summary', ...profile.data_rules.required_booking_fields]) {
    if (!(field in intentRecord) || isBlank(intentRecord[field])) {
      issues.push({
        code: 'missing_booking_field',
        severity: 'fail',
        message: `Restaurant intent must include ${field}.`,
      });
    }
  }

  const restaurants = Array.isArray(intentRecord.restaurants) ? intentRecord.restaurants.filter(isRecord) : [];
  if (restaurants.length === 0) {
    issues.push({
      code: 'missing_restaurant_candidates',
      severity: 'fail',
      message: 'Restaurant intent must include at least one candidate restaurant.',
    });
  }

  if (restaurants.length > profile.layout_rules.max_restaurant_cards) {
    issues.push({
      code: 'too_many_restaurants',
      severity: 'fail',
      message: `Restaurant intent includes ${restaurants.length} candidates; budget is ${profile.layout_rules.max_restaurant_cards}.`,
    });
  }

  restaurants.forEach((restaurant, index) => {
    for (const field of profile.data_rules.required_restaurant_fields) {
      if (!(field in restaurant) || isBlank(restaurant[field])) {
        issues.push({
          code: 'missing_restaurant_field',
          severity: 'fail',
          message: `Restaurant candidate ${index + 1} must include ${field}.`,
        });
      }
    }
  });

  const actions = Array.isArray(intentRecord.primaryActions) ? intentRecord.primaryActions.filter(isRecord) : [];
  if (actions.length === 0) {
    issues.push({
      code: 'missing_primary_actions',
      severity: 'fail',
      message: 'Restaurant intent must include at least one primary action.',
    });
  }

  if (actions.length > profile.layout_rules.max_primary_actions) {
    issues.push({
      code: 'too_many_primary_actions',
      severity: 'fail',
      message: `Restaurant intent includes ${actions.length} primary actions; budget is ${profile.layout_rules.max_primary_actions}.`,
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
        message: `Restaurant action ${id || '(missing id)'} is not approved by the generation profile.`,
      });
    }

    if (label.trim().length === 0) {
      issues.push({
        code: 'missing_action_label',
        severity: 'fail',
        message: `Restaurant action ${id || '(missing id)'} must include visible button text.`,
      });
    }
  }

  return createValidation('intent', issues);
}

export function validateRestaurantMessagesAgainstProfile(
  messages: JsonRecord[] | null | undefined,
  profile: RestaurantA2uiGenerationProfile,
  runtimeContext: JsonRecord = {},
): A2uiGenerationProfileValidation {
  const issues: A2uiGenerationProfileIssue[] = [];
  const nextMessages = Array.isArray(messages) ? messages : [];
  const updateComponents = readUpdateComponents(nextMessages);
  const components = updateComponents.flatMap((update) => update.components);
  const componentIds = new Set(
    components.map((component) => (typeof component.id === 'string' ? component.id : '')).filter(Boolean),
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

  const restaurantCards = components.filter(
    (component) =>
      typeof component.id === 'string' &&
      /^restaurant-[a-z0-9-]+$/.test(component.id) &&
      component.component === 'Card',
  );
  if (restaurantCards.length > profile.layout_rules.max_restaurant_cards) {
    issues.push({
      code: 'too_many_restaurant_cards',
      severity: 'fail',
      message: `A2UI messages emit ${restaurantCards.length} restaurant cards; budget is ${profile.layout_rules.max_restaurant_cards}.`,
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
      message: `A2UI messages emit ${actionButtons.length} primary action buttons; budget is ${profile.layout_rules.max_primary_actions}.`,
    });
  }

  const dataPaths = collectDataModelPaths(nextMessages);
  for (const path of ['/booking', '/restaurants']) {
    if (!dataPaths.has(path)) {
      issues.push({
        code: 'missing_data_model_path',
        severity: 'fail',
        message: `A2UI messages must update data model path ${path}.`,
      });
    }
  }

  const boundPaths = collectBoundDataPaths(components);
  for (const path of profile.data_rules.required_data_paths.filter((path) => path !== '/booking' && path !== '/restaurants')) {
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

  if (!components.some((component) => component.id === 'restaurant-list-title' && component.variant === 'h2')) {
    issues.push({
      code: 'missing_candidate_list_heading',
      severity: 'fail',
      message: 'A2UI messages must introduce candidate restaurants with an h2 heading.',
    });
  }

  return createValidation('messages', issues);
}

function addProfileCoverageIssues(
  profile: RestaurantA2uiGenerationProfile,
  issues: A2uiGenerationProfileIssue[],
) {
  if (profile.kind !== 'a2ui_generation_profile') {
    issues.push({
      code: 'invalid_profile_kind',
      severity: 'fail',
      message: 'Profile kind must be a2ui_generation_profile.',
    });
  }

  if (profile.surface_domain !== 'restaurant') {
    issues.push({
      code: 'unsupported_surface_domain',
      severity: 'fail',
      message: 'This validator supports restaurant generation profiles.',
    });
  }

  if (profile.allowed_a2ui_components.length === 0) {
    issues.push({
      code: 'missing_allowed_components',
      severity: 'fail',
      message: 'Generation profile must include allowed A2UI components.',
    });
  }

  if (profile.layout_rules.required_component_ids.length === 0) {
    issues.push({
      code: 'missing_layout_rules',
      severity: 'fail',
      message: 'Generation profile must include required layout component IDs.',
    });
  }

  if (
    profile.data_rules.required_booking_fields.length === 0 ||
    profile.data_rules.required_restaurant_fields.length === 0 ||
    profile.data_rules.required_data_paths.length === 0
  ) {
    issues.push({
      code: 'missing_data_rules',
      severity: 'fail',
      message: 'Generation profile must include required booking fields, restaurant fields, and data paths.',
    });
  }

  if (profile.action_rules.allowed_event_ids.length === 0 || profile.action_rules.required_context_paths.length === 0) {
    issues.push({
      code: 'missing_action_rules',
      severity: 'fail',
      message: 'Generation profile must include allowed action IDs and required action context paths.',
    });
  }

  if (
    profile.accessibility_rules.visible_labels.length === 0 ||
    profile.accessibility_rules.heading_hierarchy.length === 0 ||
    profile.accessibility_rules.button_text.length === 0 ||
    profile.accessibility_rules.focus_safe_actions.length === 0
  ) {
    issues.push({
      code: 'missing_accessibility_rules',
      severity: 'fail',
      message: 'Generation profile must include visible-label, heading, button-text, and focus-safe action rules.',
    });
  }

  addVisualRuleIssues(profile.visual_rules, issues);
}
