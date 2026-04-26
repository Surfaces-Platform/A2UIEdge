import type { A2uiVisualRules } from '../../a2uiVisualRules';

export type GenerationProfileSurface =
  | 'restaurant'
  | 'travel'
  | 'candidate-review'
  | 'issue-triage'
  | 'event-ops'
  | 'lesson-plan'
  | 'home-project';

export type A2uiGenerationProfileIssue = {
  code: string;
  severity: 'warn' | 'fail';
  message: string;
};

export type A2uiGenerationProfileValidation = {
  version: '1.0.0';
  kind: 'a2ui_generation_profile_validation';
  target: 'intent' | 'messages';
  status: 'pass' | 'warn' | 'fail';
  issues: A2uiGenerationProfileIssue[];
};

type A2uiGenerationProfileBase<TSurface extends GenerationProfileSurface> = {
  version: '1.0.0';
  kind: 'a2ui_generation_profile';
  profile_id: string;
  feature_intent: string;
  surface_domain: TSurface;
  allowed_a2ui_components: string[];
  visual_rules: A2uiVisualRules;
  action_rules: {
    allowed_event_ids: string[];
    required_context_paths: string[];
    rules: string[];
  };
  accessibility_rules: {
    visible_labels: string[];
    heading_hierarchy: string[];
    button_text: string[];
    focus_safe_actions: string[];
  };
  runtime_budget: {
    max_message_count: number;
    max_surface_components: number;
    ajkit_hot_path_calls: 0;
  };
  provenance: {
    workflow_id: string;
    guardrail_ids: string[];
    guideline_profile_ids: string[];
    constraint_pack_ids: string[];
    example_ids: string[];
    exported_by: string;
  };
  escalation_items: string[];
};

export type RestaurantA2uiGenerationProfile = A2uiGenerationProfileBase<'restaurant'> & {
  profile_id: 'restaurant.a2ui-generation-profile.v0_1';
  layout_rules: {
    max_restaurant_cards: number;
    max_primary_actions: number;
    required_component_ids: string[];
    required_sections: string[];
  };
  data_rules: {
    required_booking_fields: string[];
    required_restaurant_fields: string[];
    required_data_paths: string[];
  };
};

export type TravelA2uiGenerationProfile = A2uiGenerationProfileBase<'travel'> & {
  profile_id: 'travel.a2ui-generation-profile.v0_1';
  layout_rules: {
    min_day_plans: number;
    max_day_plans: number;
    min_activities_per_day: number;
    max_activities_per_day: number;
    max_primary_actions: number;
    required_component_ids: string[];
    required_sections: string[];
  };
  data_rules: {
    required_trip_fields: string[];
    required_lodging_fields: string[];
    required_logistics_fields: string[];
    required_day_fields: string[];
    required_activity_fields: string[];
    required_data_paths: string[];
  };
};

export type CandidateReviewA2uiGenerationProfile = A2uiGenerationProfileBase<'candidate-review'> & {
  profile_id: 'candidate-review.a2ui-generation-profile.v0_1';
  layout_rules: {
    min_candidates: number;
    max_candidates: number;
    max_primary_actions: number;
    required_component_ids: string[];
    required_sections: string[];
  };
  data_rules: {
    required_role_fields: string[];
    required_candidate_fields: string[];
    min_review_criteria: number;
    max_review_criteria: number;
    min_strengths_per_candidate: number;
    max_strengths_per_candidate: number;
    min_concerns_per_candidate: number;
    max_concerns_per_candidate: number;
    min_interview_focus_per_candidate: number;
    max_interview_focus_per_candidate: number;
    required_data_paths: string[];
  };
};

export type IssueTriageA2uiGenerationProfile = A2uiGenerationProfileBase<'issue-triage'> & {
  profile_id: 'issue-triage.a2ui-generation-profile.v0_1';
  layout_rules: {
    min_issues: number;
    max_issues: number;
    max_primary_actions: number;
    required_component_ids: string[];
    required_sections: string[];
  };
  data_rules: {
    required_triage_fields: string[];
    required_issue_fields: string[];
    min_triage_criteria: number;
    max_triage_criteria: number;
    min_repro_steps_per_issue: number;
    max_repro_steps_per_issue: number;
    min_evidence_items_per_issue: number;
    max_evidence_items_per_issue: number;
    required_data_paths: string[];
  };
};

type WorkflowSurfaceA2uiGenerationProfile<
  TSurface extends 'event-ops' | 'lesson-plan' | 'home-project',
  TProfileId extends string,
> = A2uiGenerationProfileBase<TSurface> & {
  profile_id: TProfileId;
  layout_rules: {
    min_items: number;
    max_items: number;
    max_primary_actions: number;
    required_component_ids: string[];
    required_sections: string[];
  };
  data_rules: {
    context_path: string;
    items_path: string;
    criteria_key: string;
    required_context_fields: string[];
    required_item_fields: string[];
    min_criteria: number;
    max_criteria: number;
    min_details_per_item: number;
    max_details_per_item: number;
    min_supports_per_item: number;
    max_supports_per_item: number;
    required_data_paths: string[];
  };
};

export type EventOpsA2uiGenerationProfile = WorkflowSurfaceA2uiGenerationProfile<
  'event-ops',
  'event-ops.a2ui-generation-profile.v0_1'
>;

export type LessonPlanA2uiGenerationProfile = WorkflowSurfaceA2uiGenerationProfile<
  'lesson-plan',
  'lesson-plan.a2ui-generation-profile.v0_1'
>;

export type HomeProjectA2uiGenerationProfile = WorkflowSurfaceA2uiGenerationProfile<
  'home-project',
  'home-project.a2ui-generation-profile.v0_1'
>;

export type A2uiGenerationProfile =
  | RestaurantA2uiGenerationProfile
  | TravelA2uiGenerationProfile
  | CandidateReviewA2uiGenerationProfile
  | IssueTriageA2uiGenerationProfile
  | EventOpsA2uiGenerationProfile
  | LessonPlanA2uiGenerationProfile
  | HomeProjectA2uiGenerationProfile;

export type ProfileSource = 'fixture' | 'live';
export type ProfileTransport = 'fixture' | 'loopback-http' | 'stdio-fallback';

export type GenerationProfileApiResponse = {
  surface: GenerationProfileSurface;
  source: ProfileSource;
  profile: A2uiGenerationProfile;
  metadata: {
    fetchedAt: string;
    profileId: string;
    featureIntent: string;
    transport: ProfileTransport;
    endpoint?: string;
    ajkitPath?: string;
  };
};

export const generationProfileSurfaces = [
  'restaurant',
  'travel',
  'candidate-review',
  'issue-triage',
  'event-ops',
  'lesson-plan',
  'home-project',
] as const;
export const generationProfileSources = ['fixture', 'live'] as const;
