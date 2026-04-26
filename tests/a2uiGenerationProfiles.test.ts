import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { MessageProcessor } from '@a2ui/web_core/v0_9';
import { basicCatalog } from '@a2ui/react/v0_9';
import { describe, expect, it } from 'vitest';
import candidateReviewManifest from '../shared/a2ui-generation-profiles/candidate-review/manifest.a2ui.json';
import issueTriageManifest from '../shared/a2ui-generation-profiles/issue-triage/manifest.a2ui.json';
import restaurantManifest from '../shared/a2ui-generation-profiles/restaurant/manifest.a2ui.json';
import travelManifest from '../shared/a2ui-generation-profiles/travel/manifest.a2ui.json';
import { extractAjkitManifestDraft } from '../shared/a2ui-generation-profiles/adapters/ajkit/extract-manifest';
import { extractCsfManifestDraft } from '../shared/a2ui-generation-profiles/adapters/storybook/extract-manifest';
import { validateIntentAgainstProfile, validateMessagesAgainstProfile } from '../shared/a2ui-generation-profiles/core/validate';
import type { A2uiGenerationProfile } from '../shared/a2ui-generation-profiles/core/types';
import {
  candidateReviewGenerationProfile,
  exampleCandidateReviewProfileIntent,
  exampleCandidateReviewProfileMessages,
} from '../shared/a2ui-generation-profiles/candidate-review/examples';
import {
  eventOpsGenerationProfile,
  exampleEventOpsProfileIntent,
  exampleEventOpsProfileMessages,
} from '../shared/a2ui-generation-profiles/event-ops/examples';
import {
  exampleHomeProjectProfileIntent,
  exampleHomeProjectProfileMessages,
  homeProjectGenerationProfile,
} from '../shared/a2ui-generation-profiles/home-project/examples';
import {
  exampleIssueTriageProfileIntent,
  exampleIssueTriageProfileMessages,
  issueTriageGenerationProfile,
} from '../shared/a2ui-generation-profiles/issue-triage/examples';
import {
  exampleLessonPlanProfileIntent,
  exampleLessonPlanProfileMessages,
  lessonPlanGenerationProfile,
} from '../shared/a2ui-generation-profiles/lesson-plan/examples';
import {
  exampleRestaurantProfileIntent,
  exampleRestaurantProfileMessages,
  restaurantGenerationProfile,
} from '../shared/a2ui-generation-profiles/restaurant/examples';
import {
  exampleTravelProfileIntent,
  exampleTravelProfileMessages,
  travelGenerationProfile,
} from '../shared/a2ui-generation-profiles/travel/examples';
import { restaurantSurfaceId } from '../shared/a2uiCompiler';
import { candidateReviewSurfaceId } from '../shared/candidateReviewA2uiCompiler';
import { eventOpsSurfaceId } from '../shared/eventOpsA2uiCompiler';
import { homeProjectSurfaceId } from '../shared/homeProjectA2uiCompiler';
import { issueTriageSurfaceId } from '../shared/issueTriageA2uiCompiler';
import { lessonPlanSurfaceId } from '../shared/lessonPlanA2uiCompiler';
import { travelSurfaceId } from '../shared/travelA2uiCompiler';
import { elevatedVisualRecipeId } from '../shared/a2uiVisualRules';

type TestMessage = Record<string, unknown>;
type TestComponent = Record<string, unknown>;

describe('A2UI generation profiles', () => {
  it('keeps restaurant and travel manifests aligned with AJKit extraction', () => {
    expect(restaurantManifest).toEqual(extractAjkitManifestDraft('restaurant'));
    expect(travelManifest).toEqual(extractAjkitManifestDraft('travel'));
    expect(candidateReviewManifest).toEqual(extractAjkitManifestDraft('candidate-review'));
    expect(issueTriageManifest).toEqual(extractAjkitManifestDraft('issue-triage'));

    expect(restaurantManifest.source).toMatchObject({
      type: 'agentic-judgment-kit-generation-profile',
      root: 'shared/a2ui-generation-profiles/restaurant',
      profile: 'profile.fixture.json',
    });
    expect(travelManifest.source).toMatchObject({
      type: 'agentic-judgment-kit-generation-profile',
      root: 'shared/a2ui-generation-profiles/travel',
      profile: 'profile.fixture.json',
    });
    expect(candidateReviewManifest.source).toMatchObject({
      type: 'agentic-judgment-kit-generation-profile',
      root: 'shared/a2ui-generation-profiles/candidate-review',
      profile: 'profile.fixture.json',
    });
    expect(issueTriageManifest.source).toMatchObject({
      type: 'agentic-judgment-kit-generation-profile',
      root: 'shared/a2ui-generation-profiles/issue-triage',
      profile: 'profile.fixture.json',
    });
    expect(restaurantManifest.entrypoints).toEqual({
      intentContract: '../../restaurantIntent.ts',
      compiler: '../../a2uiCompiler.ts',
      validation: 'validate.ts',
    });
    expect(travelManifest.entrypoints).toEqual({
      intentContract: '../../travelIntent.ts',
      compiler: '../../travelA2uiCompiler.ts',
      validation: 'validate.ts',
    });
    expect(candidateReviewManifest.entrypoints).toEqual({
      intentContract: '../../candidateReviewIntent.ts',
      compiler: '../../candidateReviewA2uiCompiler.ts',
      validation: 'validate.ts',
    });
    expect(issueTriageManifest.entrypoints).toEqual({
      intentContract: '../../issueTriageIntent.ts',
      compiler: '../../issueTriageA2uiCompiler.ts',
      validation: 'validate.ts',
    });
  });

  it('keeps Storybook evidence optional and outside the canonical source path', () => {
    const storybookDraft = extractCsfManifestDraft();

    expect(storybookDraft.source).toMatchObject({
      type: 'storybook-csf',
      root: 'shared/a2ui-generation-profiles/evidence/storybook',
      tokens: ['shared/a2ui-generation-profiles/evidence/tokens/design-system.tokens.json'],
    });
    expect(storybookDraft.validation.canonicalProfile).toBe(
      'shared/a2ui-generation-profiles/restaurant/profile.fixture.json',
    );
    expect(storybookDraft.source.root).not.toBe(restaurantManifest.source.root);
  });

  it('requires the approved AJKit visual recipe on every generation profile', () => {
    for (const profile of [
      restaurantGenerationProfile,
      travelGenerationProfile,
      candidateReviewGenerationProfile,
      issueTriageGenerationProfile,
      eventOpsGenerationProfile,
      lessonPlanGenerationProfile,
      homeProjectGenerationProfile,
    ]) {
      expect(profile.visual_rules).toMatchObject({
        recipe_id: elevatedVisualRecipeId,
        surface_tone: 'monochrome',
        density: 'comfortable',
        action_emphasis: {
          max_primary_actions: 1,
          secondary_variant: 'borderless',
        },
        theme: {
          primaryColor: '#111111',
          agentDisplayName: 'AJKit',
        },
      });
      expect(profile.runtime_budget.ajkit_hot_path_calls).toBe(0);
    }
  });

  it('validates restaurant intent and messages against the restaurant generation profile', () => {
    expect(validateIntentAgainstProfile(exampleRestaurantProfileIntent, restaurantGenerationProfile).status).toBe(
      'pass',
    );
    expect(
      validateIntentAgainstProfile(
        {
          ...exampleRestaurantProfileIntent,
          primaryActions: [{ id: 'pay-deposit', label: 'Pay deposit' }],
        },
        restaurantGenerationProfile,
      ).issues,
    ).toEqual(expect.arrayContaining([expect.objectContaining({ code: 'unknown_action_id' })]));

    expect(
      validateMessagesAgainstProfile(exampleRestaurantProfileMessages, restaurantGenerationProfile).status,
    ).toBe('pass');
    expect(
      validateMessagesAgainstProfile(
        withComponents(exampleRestaurantProfileMessages, (components) => [
          ...components,
          { id: 'map', component: 'MapView' },
        ]),
        restaurantGenerationProfile,
      ).issues,
    ).toEqual(expect.arrayContaining([expect.objectContaining({ code: 'unknown_surface_component' })]));

    const invalidVisualProfile = cloneProfile(restaurantGenerationProfile);
    (invalidVisualProfile.visual_rules as unknown as { recipe_id: string }).recipe_id = 'ornamental-gradient-v9';
    expect(validateMessagesAgainstProfile(exampleRestaurantProfileMessages, invalidVisualProfile).issues).toEqual(
      expect.arrayContaining([expect.objectContaining({ code: 'unknown_visual_recipe' })]),
    );
  });

  it('validates travel intent and messages against the travel generation profile', () => {
    expect(validateIntentAgainstProfile(exampleTravelProfileIntent, travelGenerationProfile).status).toBe('pass');
    expect(
      validateIntentAgainstProfile(
        {
          ...exampleTravelProfileIntent,
          logistics: { ...exampleTravelProfileIntent.logistics, arrival: '' },
        },
        travelGenerationProfile,
      ).issues,
    ).toEqual(expect.arrayContaining([expect.objectContaining({ code: 'missing_logistics_field' })]));
    expect(
      validateIntentAgainstProfile(
        {
          ...exampleTravelProfileIntent,
          primaryActions: [{ id: 'reserve-flight', label: 'Reserve flight' }],
        },
        travelGenerationProfile,
      ).issues,
    ).toEqual(expect.arrayContaining([expect.objectContaining({ code: 'unknown_action_id' })]));

    expect(validateMessagesAgainstProfile(exampleTravelProfileMessages, travelGenerationProfile).status).toBe('pass');
    expect(
      validateMessagesAgainstProfile(
        withComponents(exampleTravelProfileMessages, (components) =>
          components.filter((component) => component.id !== 'days-tabs'),
        ),
        travelGenerationProfile,
      ).issues,
    ).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: 'missing_required_component' }),
        expect.objectContaining({ code: 'missing_days_tabs' }),
      ]),
    );
    expect(
      validateMessagesAgainstProfile(
        withComponents(exampleTravelProfileMessages, (components) =>
          components.map((component) =>
            component.id === 'travel-action-save-itinerary'
              ? {
                  ...component,
                  action: {
                    event: {
                      name: 'save-itinerary',
                      context: {
                        trip: { path: '/trip' },
                      },
                    },
                  },
                }
              : component,
          ),
        ),
        travelGenerationProfile,
      ).issues,
    ).toEqual(expect.arrayContaining([expect.objectContaining({ code: 'missing_action_context_path' })]));
  });

  it('validates candidate review intent and messages against the candidate-review generation profile', () => {
    expect(
      validateIntentAgainstProfile(exampleCandidateReviewProfileIntent, candidateReviewGenerationProfile).status,
    ).toBe('pass');
    expect(
      validateIntentAgainstProfile(
        {
          ...exampleCandidateReviewProfileIntent,
          candidates: exampleCandidateReviewProfileIntent.candidates.slice(0, 1),
        },
        candidateReviewGenerationProfile,
      ).issues,
    ).toEqual(expect.arrayContaining([expect.objectContaining({ code: 'too_few_candidates' })]));
    expect(
      validateIntentAgainstProfile(
        {
          ...exampleCandidateReviewProfileIntent,
          primaryActions: [{ id: 'send-offer', label: 'Send offer' }],
        },
        candidateReviewGenerationProfile,
      ).issues,
    ).toEqual(expect.arrayContaining([expect.objectContaining({ code: 'unknown_action_id' })]));

    expect(
      validateMessagesAgainstProfile(exampleCandidateReviewProfileMessages, candidateReviewGenerationProfile).status,
    ).toBe('pass');
    expect(
      validateMessagesAgainstProfile(
        withComponents(exampleCandidateReviewProfileMessages, (components) =>
          components.filter((component) => component.id !== 'candidate-tabs'),
        ),
        candidateReviewGenerationProfile,
      ).issues,
    ).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: 'missing_required_component' }),
        expect.objectContaining({ code: 'missing_candidate_tabs' }),
      ]),
    );
    expect(
      validateMessagesAgainstProfile(
        withComponents(exampleCandidateReviewProfileMessages, (components) =>
          components.map((component) =>
            component.id === 'candidate-action-advance-candidate'
              ? {
                  ...component,
                  action: {
                    event: {
                      name: 'advance-candidate',
                      context: {
                        role: { path: '/role' },
                      },
                    },
                  },
                }
              : component,
          ),
        ),
        candidateReviewGenerationProfile,
      ).issues,
    ).toEqual(expect.arrayContaining([expect.objectContaining({ code: 'missing_action_context_path' })]));
  });

  it('validates issue triage intent and messages against the issue-triage generation profile', () => {
    expect(validateIntentAgainstProfile(exampleIssueTriageProfileIntent, issueTriageGenerationProfile).status).toBe(
      'pass',
    );
    expect(
      validateIntentAgainstProfile(
        {
          ...exampleIssueTriageProfileIntent,
          issues: exampleIssueTriageProfileIntent.issues.slice(0, 1),
        },
        issueTriageGenerationProfile,
      ).issues,
    ).toEqual(expect.arrayContaining([expect.objectContaining({ code: 'too_few_issues' })]));
    expect(
      validateIntentAgainstProfile(
        {
          ...exampleIssueTriageProfileIntent,
          primaryActions: [{ id: 'close-ticket', label: 'Close ticket' }],
        },
        issueTriageGenerationProfile,
      ).issues,
    ).toEqual(expect.arrayContaining([expect.objectContaining({ code: 'unknown_action_id' })]));

    expect(validateMessagesAgainstProfile(exampleIssueTriageProfileMessages, issueTriageGenerationProfile).status).toBe(
      'pass',
    );
    expect(
      validateMessagesAgainstProfile(
        withComponents(exampleIssueTriageProfileMessages, (components) =>
          components.filter((component) => component.id !== 'issue-tabs'),
        ),
        issueTriageGenerationProfile,
      ).issues,
    ).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ code: 'missing_required_component' }),
        expect.objectContaining({ code: 'missing_issue_tabs' }),
      ]),
    );
    expect(
      validateMessagesAgainstProfile(
        withComponents(exampleIssueTriageProfileMessages, (components) =>
          components.map((component) =>
            component.id === 'issue-action-assign-owner'
              ? {
                  ...component,
                  action: {
                    event: {
                      name: 'assign-owner',
                      context: {
                        triage: { path: '/triage' },
                      },
                    },
                  },
                }
              : component,
          ),
        ),
        issueTriageGenerationProfile,
      ).issues,
    ).toEqual(expect.arrayContaining([expect.objectContaining({ code: 'missing_action_context_path' })]));
  });

  it('validates workflow proof intents and messages against their generation profiles', () => {
    for (const { intent, profile, messages, invalidIntent, missingActionContextCode } of [
      {
        intent: exampleEventOpsProfileIntent,
        profile: eventOpsGenerationProfile,
        messages: exampleEventOpsProfileMessages,
        invalidIntent: {
          ...exampleEventOpsProfileIntent,
          runbookItems: exampleEventOpsProfileIntent.runbookItems.slice(0, 1),
        },
        missingActionContextCode: 'missing_action_context_path',
      },
      {
        intent: exampleLessonPlanProfileIntent,
        profile: lessonPlanGenerationProfile,
        messages: exampleLessonPlanProfileMessages,
        invalidIntent: {
          ...exampleLessonPlanProfileIntent,
          activities: exampleLessonPlanProfileIntent.activities.slice(0, 1),
        },
        missingActionContextCode: 'missing_action_context_path',
      },
      {
        intent: exampleHomeProjectProfileIntent,
        profile: homeProjectGenerationProfile,
        messages: exampleHomeProjectProfileMessages,
        invalidIntent: {
          ...exampleHomeProjectProfileIntent,
          tasks: exampleHomeProjectProfileIntent.tasks.slice(0, 1),
        },
        missingActionContextCode: 'missing_action_context_path',
      },
    ]) {
      expect(validateIntentAgainstProfile(intent, profile).status).toBe('pass');
      expect(validateIntentAgainstProfile(invalidIntent as never, profile).issues).toEqual(
        expect.arrayContaining([expect.objectContaining({ code: 'too_few_items' })]),
      );
      expect(
        validateIntentAgainstProfile(
          {
            ...intent,
            primaryActions: [{ id: 'send-message', label: 'Send message' }],
          } as never,
          profile,
        ).issues,
      ).toEqual(expect.arrayContaining([expect.objectContaining({ code: 'unknown_action_id' })]));

      expect(validateMessagesAgainstProfile(messages, profile).status).toBe('pass');
      expect(
        validateMessagesAgainstProfile(
          withComponents(messages, (components) => components.filter((component) => component.id !== 'item-tabs')),
          profile,
        ).issues,
      ).toEqual(
        expect.arrayContaining([
          expect.objectContaining({ code: 'missing_required_component' }),
          expect.objectContaining({ code: 'missing_item_tabs' }),
        ]),
      );
      expect(
        validateMessagesAgainstProfile(
          withComponents(messages, (components) =>
            components.map((component) =>
              component.id === `action-${profile.action_rules.allowed_event_ids[0]}`
                ? {
                    ...component,
                    action: {
                      event: {
                        name: profile.action_rules.allowed_event_ids[0],
                        context: {
                          context: { path: profile.data_rules.context_path },
                        },
                      },
                    },
                  }
                : component,
            ),
          ),
          profile,
        ).issues,
      ).toEqual(expect.arrayContaining([expect.objectContaining({ code: missingActionContextCode })]));
    }
  });

  it('keeps emitted runtime components inside the approved profile budgets', () => {
    expect(collectComponentNames(exampleRestaurantProfileMessages)).toEqual(
      expect.arrayContaining(restaurantGenerationProfile.allowed_a2ui_components),
    );

    const travelComponents = collectComponentNames(exampleTravelProfileMessages);
    expect(travelComponents.filter((component) => !travelGenerationProfile.allowed_a2ui_components.includes(component))).toEqual(
      [],
    );
    expect(travelComponents).toContain('Tabs');

    const candidateReviewComponents = collectComponentNames(exampleCandidateReviewProfileMessages);
    expect(
      candidateReviewComponents.filter(
        (component) => !candidateReviewGenerationProfile.allowed_a2ui_components.includes(component),
      ),
    ).toEqual([]);
    expect(candidateReviewComponents).toContain('Tabs');

    const issueTriageComponents = collectComponentNames(exampleIssueTriageProfileMessages);
    expect(
      issueTriageComponents.filter((component) => !issueTriageGenerationProfile.allowed_a2ui_components.includes(component)),
    ).toEqual([]);
    expect(issueTriageComponents).toContain('Tabs');

    for (const { messages, profile } of [
      { messages: exampleEventOpsProfileMessages, profile: eventOpsGenerationProfile },
      { messages: exampleLessonPlanProfileMessages, profile: lessonPlanGenerationProfile },
      { messages: exampleHomeProjectProfileMessages, profile: homeProjectGenerationProfile },
    ]) {
      const components = collectComponentNames(messages);
      expect(components.filter((component) => !profile.allowed_a2ui_components.includes(component))).toEqual([]);
      expect(components).toContain('Tabs');
    }
  });

  it('keeps generated A2UI messages free of raw style and class escape hatches', () => {
    for (const messages of [
      exampleRestaurantProfileMessages,
      exampleTravelProfileMessages,
      exampleCandidateReviewProfileMessages,
      exampleIssueTriageProfileMessages,
      exampleEventOpsProfileMessages,
      exampleLessonPlanProfileMessages,
      exampleHomeProjectProfileMessages,
    ]) {
      expect(collectForbiddenMessageKeys(messages)).toEqual([]);
    }
  });

  it('keeps compiler/runtime files free of AJKit clients and profile-tooling bloat', () => {
    const runtimeFiles = [
      'shared/a2uiCompiler.ts',
      'shared/candidateReviewA2uiCompiler.ts',
      'shared/issueTriageA2uiCompiler.ts',
      'shared/travelA2uiCompiler.ts',
      'shared/eventOpsA2uiCompiler.ts',
      'shared/lessonPlanA2uiCompiler.ts',
      'shared/homeProjectA2uiCompiler.ts',
      'shared/workflowA2uiCompiler.ts',
      'shared/a2uiVisualRules.ts',
      'shared/restaurantIntent.ts',
      'shared/candidateReviewIntent.ts',
      'shared/issueTriageIntent.ts',
      'shared/travelIntent.ts',
      'shared/eventOpsIntent.ts',
      'shared/lessonPlanIntent.ts',
      'shared/homeProjectIntent.ts',
    ];
    const bannedImports = [
      /@modelcontextprotocol\/sdk/,
      /\/AgenticJudgmentKit\//,
      /a2ui-generation-profiles\/adapters/,
      /a2ui-generation-profiles\/evidence/,
      /profile\.fixture\.json/,
      /examples/,
      /validate\.ts/,
      /token-ingestion/,
      /a2ui_generation_profile/,
      /a2ui_generation_constraints/,
    ];

    for (const file of runtimeFiles) {
      const source = readFileSync(resolve(file), 'utf8');
      for (const bannedImport of bannedImports) {
        expect(source).not.toMatch(bannedImport);
      }
    }
  });

  it('can be consumed by the A2UI processor for both restaurant and travel surfaces', () => {
    const processor = new MessageProcessor([basicCatalog]);

    expect(() => processor.processMessages(exampleRestaurantProfileMessages as never)).not.toThrow();
    expect(processor.model.getSurface(restaurantSurfaceId)).toBeTruthy();

    expect(() => processor.processMessages(exampleTravelProfileMessages as never)).not.toThrow();
    expect(processor.model.getSurface(travelSurfaceId)).toBeTruthy();

    expect(() => processor.processMessages(exampleCandidateReviewProfileMessages as never)).not.toThrow();
    expect(processor.model.getSurface(candidateReviewSurfaceId)).toBeTruthy();

    expect(() => processor.processMessages(exampleIssueTriageProfileMessages as never)).not.toThrow();
    expect(processor.model.getSurface(issueTriageSurfaceId)).toBeTruthy();

    expect(() => processor.processMessages(exampleEventOpsProfileMessages as never)).not.toThrow();
    expect(processor.model.getSurface(eventOpsSurfaceId)).toBeTruthy();

    expect(() => processor.processMessages(exampleLessonPlanProfileMessages as never)).not.toThrow();
    expect(processor.model.getSurface(lessonPlanSurfaceId)).toBeTruthy();

    expect(() => processor.processMessages(exampleHomeProjectProfileMessages as never)).not.toThrow();
    expect(processor.model.getSurface(homeProjectSurfaceId)).toBeTruthy();
  });
});

function withComponents(
  messages: TestMessage[],
  transform: (components: TestComponent[]) => TestComponent[],
) {
  const cloned = cloneMessages(messages);
  const update = cloned.find((message) => 'updateComponents' in message)?.updateComponents as
    | { components: TestComponent[] }
    | undefined;

  if (!update) {
    throw new Error('Expected updateComponents message.');
  }

  update.components = transform(update.components);
  return cloned;
}

function collectComponentNames(messages: TestMessage[]) {
  return readComponents(messages)
    .map((component) => (typeof component.component === 'string' ? component.component : ''))
    .filter(Boolean);
}

function readComponents(messages: TestMessage[]) {
  const update = messages.find((message) => 'updateComponents' in message)?.updateComponents as
    | { components: TestComponent[] }
    | undefined;

  return update?.components ?? [];
}

function cloneMessages(messages: TestMessage[]) {
  return JSON.parse(JSON.stringify(messages)) as TestMessage[];
}

function cloneProfile(profile: A2uiGenerationProfile) {
  return JSON.parse(JSON.stringify(profile)) as A2uiGenerationProfile;
}

function collectForbiddenMessageKeys(value: unknown, path = '$'): string[] {
  if (Array.isArray(value)) {
    return value.flatMap((item, index) => collectForbiddenMessageKeys(item, `${path}[${index}]`));
  }

  if (!value || typeof value !== 'object') {
    return [];
  }

  return Object.entries(value).flatMap(([key, nested]) => {
    const nextPath = `${path}.${key}`;
    const isForbiddenEscape = key === 'className' || key === 'style';
    return [
      ...(isForbiddenEscape ? [nextPath] : []),
      ...collectForbiddenMessageKeys(nested, nextPath),
    ];
  });
}
