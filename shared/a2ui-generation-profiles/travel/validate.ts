import type { TravelUiIntent } from '../../travelIntent';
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
  TravelA2uiGenerationProfile,
} from '../core/types';

export function validateTravelIntentAgainstProfile(
  intent: TravelUiIntent | JsonRecord | null | undefined,
  profile: TravelA2uiGenerationProfile,
  runtimeContext: JsonRecord = {},
): A2uiGenerationProfileValidation {
  const issues: A2uiGenerationProfileIssue[] = [];

  addProfileCoverageIssues(profile, issues);
  addRuntimeBudgetIssues(profile.runtime_budget.ajkit_hot_path_calls, runtimeContext, issues);

  if (!intent || !isRecord(intent)) {
    issues.push({
      code: 'missing_intent',
      severity: 'fail',
      message: 'Travel intent is required.',
    });
    return createValidation('intent', issues);
  }

  const intentRecord = intent as JsonRecord;

  for (const field of ['title', 'summary', ...profile.data_rules.required_trip_fields]) {
    if (!(field in intentRecord) || isBlank(intentRecord[field])) {
      issues.push({
        code: 'missing_trip_field',
        severity: 'fail',
        message: `Travel intent must include ${field}.`,
      });
    }
  }

  const lodging = readRecord(intentRecord.lodging);
  for (const field of profile.data_rules.required_lodging_fields) {
    if (!lodging || !(field in lodging) || isBlank(lodging[field])) {
      issues.push({
        code: 'missing_lodging_field',
        severity: 'fail',
        message: `Travel intent must include lodging.${field}.`,
      });
    }
  }

  const logistics = readRecord(intentRecord.logistics);
  for (const field of profile.data_rules.required_logistics_fields) {
    if (!logistics || !(field in logistics) || isBlank(logistics[field])) {
      issues.push({
        code: 'missing_logistics_field',
        severity: 'fail',
        message: `Travel intent must include logistics.${field}.`,
      });
    }
  }

  const dailyPlans = Array.isArray(intentRecord.dailyPlans) ? intentRecord.dailyPlans.filter(isRecord) : [];
  if (dailyPlans.length < profile.layout_rules.min_day_plans) {
    issues.push({
      code: 'too_few_day_plans',
      severity: 'fail',
      message: `Travel intent includes ${dailyPlans.length} day plans; minimum is ${profile.layout_rules.min_day_plans}.`,
    });
  }

  if (dailyPlans.length > profile.layout_rules.max_day_plans) {
    issues.push({
      code: 'too_many_day_plans',
      severity: 'fail',
      message: `Travel intent includes ${dailyPlans.length} day plans; maximum is ${profile.layout_rules.max_day_plans}.`,
    });
  }

  dailyPlans.forEach((day, index) => {
    for (const field of profile.data_rules.required_day_fields) {
      if (!(field in day) || isBlank(day[field])) {
        issues.push({
          code: 'missing_day_field',
          severity: 'fail',
          message: `Travel day ${index + 1} must include ${field}.`,
        });
      }
    }

    const activities = Array.isArray(day.activities) ? day.activities.filter(isRecord) : [];
    if (activities.length < profile.layout_rules.min_activities_per_day) {
      issues.push({
        code: 'too_few_activities',
        severity: 'fail',
        message: `Travel day ${index + 1} includes ${activities.length} activities; minimum is ${profile.layout_rules.min_activities_per_day}.`,
      });
    }

    if (activities.length > profile.layout_rules.max_activities_per_day) {
      issues.push({
        code: 'too_many_activities',
        severity: 'fail',
        message: `Travel day ${index + 1} includes ${activities.length} activities; maximum is ${profile.layout_rules.max_activities_per_day}.`,
      });
    }

    activities.forEach((activity, activityIndex) => {
      for (const field of profile.data_rules.required_activity_fields) {
        if (!(field in activity) || isBlank(activity[field])) {
          issues.push({
            code: 'missing_activity_field',
            severity: 'fail',
            message: `Travel day ${index + 1} activity ${activityIndex + 1} must include ${field}.`,
          });
        }
      }
    });
  });

  const actions = Array.isArray(intentRecord.primaryActions) ? intentRecord.primaryActions.filter(isRecord) : [];
  if (actions.length === 0) {
    issues.push({
      code: 'missing_primary_actions',
      severity: 'fail',
      message: 'Travel intent must include at least one primary action.',
    });
  }

  if (actions.length > profile.layout_rules.max_primary_actions) {
    issues.push({
      code: 'too_many_primary_actions',
      severity: 'fail',
      message: `Travel intent includes ${actions.length} primary actions; budget is ${profile.layout_rules.max_primary_actions}.`,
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
        message: `Travel action ${id || '(missing id)'} is not approved by the generation profile.`,
      });
    }

    if (label.trim().length === 0) {
      issues.push({
        code: 'missing_action_label',
        severity: 'fail',
        message: `Travel action ${id || '(missing id)'} must include visible button text.`,
      });
    }
  }

  return createValidation('intent', issues);
}

export function validateTravelMessagesAgainstProfile(
  messages: JsonRecord[] | null | undefined,
  profile: TravelA2uiGenerationProfile,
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

  const daysTabs = componentsById.get('days-tabs');
  if (!daysTabs || daysTabs.component !== 'Tabs') {
    issues.push({
      code: 'missing_days_tabs',
      severity: 'fail',
      message: 'A2UI messages must include a Tabs component for daily itinerary navigation.',
    });
  }

  const dayPanes = components.filter(
    (component) => typeof component.id === 'string' && component.id.startsWith('day-') && component.id.endsWith('-pane'),
  );
  if (dayPanes.length < profile.layout_rules.min_day_plans) {
    issues.push({
      code: 'too_few_day_panes',
      severity: 'fail',
      message: `A2UI messages emit ${dayPanes.length} day panes; minimum is ${profile.layout_rules.min_day_plans}.`,
    });
  }

  if (dayPanes.length > profile.layout_rules.max_day_plans) {
    issues.push({
      code: 'too_many_day_panes',
      severity: 'fail',
      message: `A2UI messages emit ${dayPanes.length} day panes; maximum is ${profile.layout_rules.max_day_plans}.`,
    });
  }

  for (const dayPane of dayPanes) {
    const children = Array.isArray(dayPane.children) ? dayPane.children.filter((child): child is string => typeof child === 'string') : [];
    const activityCards = children.filter((child) => child.startsWith('activity-'));

    if (activityCards.length < profile.layout_rules.min_activities_per_day) {
      issues.push({
        code: 'too_few_activity_cards',
        severity: 'fail',
        message: `A2UI day pane ${String(dayPane.id)} emits ${activityCards.length} activity cards; minimum is ${profile.layout_rules.min_activities_per_day}.`,
      });
    }

    if (activityCards.length > profile.layout_rules.max_activities_per_day) {
      issues.push({
        code: 'too_many_activity_cards',
        severity: 'fail',
        message: `A2UI day pane ${String(dayPane.id)} emits ${activityCards.length} activity cards; maximum is ${profile.layout_rules.max_activities_per_day}.`,
      });
    }
  }

  const actionButtons = components.filter(
    (component) =>
      typeof component.id === 'string' &&
      component.id.startsWith('travel-action-') &&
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
  for (const path of ['/trip', '/days']) {
    if (!dataPaths.has(path)) {
      issues.push({
        code: 'missing_data_model_path',
        severity: 'fail',
        message: `A2UI messages must update data model path ${path}.`,
      });
    }
  }

  const boundPaths = collectBoundDataPaths(components);
  for (const path of profile.data_rules.required_data_paths.filter((path) => path !== '/trip' && path !== '/days')) {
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

  const tabs = readRecord(daysTabs);
  const tabItems = Array.isArray(tabs?.tabs) ? tabs.tabs.filter(isRecord) : [];
  if (tabItems.length < profile.layout_rules.min_day_plans || tabItems.length > profile.layout_rules.max_day_plans) {
    issues.push({
      code: 'invalid_tabs_count',
      severity: 'fail',
      message: `A2UI tabs emit ${tabItems.length} day labels; expected between ${profile.layout_rules.min_day_plans} and ${profile.layout_rules.max_day_plans}.`,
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
      message: 'A2UI day tabs must expose visible labels.',
    });
  }

  if (!components.some((component) => component.component === 'Text' && component.variant === 'h1')) {
    issues.push({
      code: 'missing_h1_title',
      severity: 'fail',
      message: 'A2UI messages must include one visible h1 title.',
    });
  }

  if (!components.some((component) => component.id === 'days-title' && component.variant === 'h2')) {
    issues.push({
      code: 'missing_daily_itinerary_heading',
      severity: 'fail',
      message: 'A2UI messages must introduce daily itinerary with an h2 heading.',
    });
  }

  if (!components.some((component) => component.id === 'logistics-title' && component.variant === 'h2')) {
    issues.push({
      code: 'missing_logistics_heading',
      severity: 'fail',
      message: 'A2UI messages must introduce logistics with an h2 heading.',
    });
  }

  return createValidation('messages', issues);
}

function addProfileCoverageIssues(
  profile: TravelA2uiGenerationProfile,
  issues: A2uiGenerationProfileIssue[],
) {
  if (profile.kind !== 'a2ui_generation_profile') {
    issues.push({
      code: 'invalid_profile_kind',
      severity: 'fail',
      message: 'Profile kind must be a2ui_generation_profile.',
    });
  }

  if (profile.surface_domain !== 'travel') {
    issues.push({
      code: 'unsupported_surface_domain',
      severity: 'fail',
      message: 'This validator supports travel generation profiles.',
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
    profile.data_rules.required_trip_fields.length === 0 ||
    profile.data_rules.required_lodging_fields.length === 0 ||
    profile.data_rules.required_logistics_fields.length === 0 ||
    profile.data_rules.required_day_fields.length === 0 ||
    profile.data_rules.required_activity_fields.length === 0 ||
    profile.data_rules.required_data_paths.length === 0
  ) {
    issues.push({
      code: 'missing_data_rules',
      severity: 'fail',
      message: 'Generation profile must include trip, lodging, logistics, day, activity, and data-path rules.',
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
