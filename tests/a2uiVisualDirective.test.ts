import { describe, expect, it } from 'vitest';
import { compileIssueTriageIntentToA2ui } from '../shared/issueTriageA2uiCompiler';
import { exampleIssueTriageProfileIntent } from '../shared/a2ui-generation-profiles/issue-triage/examples';
import {
  validateA2uiExperienceDirectiveCandidate,
  validateA2uiVisualDirectiveCandidate,
  visualDirectiveToCssVariables,
  type A2uiExperienceDirective,
  type A2uiVisualDirective,
} from '../shared/a2uiVisualRules';

const warmDirective: A2uiVisualDirective = {
  version: '1.0.0',
  kind: 'a2ui_visual_directive',
  directive_id: 'test.neutral.warm.v1',
  visual_profile_id: 'neutral.warm.v1',
  tokens: {
    accentPrimary: '#9A3412',
    accentSecondary: '#B45309',
    surface: '#FFFBF5',
    surfaceMuted: '#FEF3C7',
    text: '#1C1917',
    border: '#FED7AA',
    focusRing: '#EA580C',
  },
  component_recipes: {
    'Button.primary': 'solid-accent',
    'Button.secondary': 'outline-neutral',
    Card: 'quiet-surface',
    'Tabs.active': 'accent-tab',
  },
  constraints: {
    contrast: 'wcag-aa',
    maxAccentColors: 2,
    noRawCss: true,
  },
  provenance: { resolver_tool: 'resolve_a2ui_visual_directive' },
  rationale: ['Warm signal selected neutral warm.'],
};

const coolDirective: A2uiVisualDirective = {
  ...warmDirective,
  directive_id: 'test.neutral.cool.v1',
  visual_profile_id: 'neutral.cool.v1',
  tokens: {
    accentPrimary: '#075985',
    accentSecondary: '#0F766E',
    surface: '#F8FAFC',
    surfaceMuted: '#E0F2FE',
    text: '#0F172A',
    border: '#BAE6FD',
    focusRing: '#0284C7',
  },
  rationale: ['Cool signal selected neutral cool.'],
};

const travelExperienceDirective: A2uiExperienceDirective = {
  version: '1.0.0',
  kind: 'a2ui_experience_directive',
  directive_id: 'travel.a2ui-generation-profile.v0_1.experience.neutral.cool.v1',
  visual: {
    visual_profile_id: 'neutral.cool.v1',
    tokens: coolDirective.tokens,
    component_recipes: coolDirective.component_recipes,
    semantic_hints: {
      imagery: ['weather-aware landmarks'],
      iconography: ['map-pin'],
    },
  },
  layout: {
    density: 'comfortable',
    grouping: 'place-aware itinerary',
    priority_sections: ['trip context', 'daily itinerary', 'logistics'],
    repeated_entity_presentation: 'tabs',
  },
  content: {
    tone: 'calm, place-aware, outdoors-and-transit focused',
    framing: 'Frame the itinerary around local movement and weather flexibility.',
    section_labels: {
      items: 'Portland-aware itinerary',
      logistics: 'Local movement',
    },
    empty_state: 'Generate a Portland-aware itinerary.',
    loading_state: 'Resolving place-aware trip options.',
    error_state: 'The trip surface could not be adapted.',
  },
  interaction: {
    primary_action_emphasis: 'first-approved-action',
    secondary_action_treatment: 'outline-neutral',
    continuation_focus: 'Refine the itinerary without claiming bookings.',
    no_side_effects_reminder: 'Actions only change generated UI state.',
  },
  constraints: {
    approved_components: ['Column', 'Row', 'Card', 'Text', 'TextField', 'Button', 'Tabs'],
    approved_actions: ['save-itinerary', 'refine-budget', 'swap-activity'],
    contrast: 'wcag-aa',
    maxAccentColors: 2,
    noRawCss: true,
    noClassNames: true,
  },
  provenance: {
    resolver_tool: 'resolve_a2ui_experience_directive',
  },
  rationale: ['Portland travel should adapt around local movement.'],
};

describe('A2UI visual directive plumbing', () => {
  it('maps semantic directive tokens to generic CSS variables', () => {
    expect(visualDirectiveToCssVariables(warmDirective)).toMatchObject({
      '--a2ui-token-accent-primary': '#9A3412',
      '--a2ui-token-surface-muted': '#FEF3C7',
      '--a2ui-token-focus-ring': '#EA580C',
    });
  });

  it('validates experience directives and exposes the visual subset to generic CSS variables', () => {
    const directive = validateA2uiExperienceDirectiveCandidate(travelExperienceDirective);

    expect(directive.visual.visual_profile_id).toBe('neutral.cool.v1');
    expect(visualDirectiveToCssVariables(directive)).toMatchObject({
      '--a2ui-token-accent-primary': '#075985',
      '--a2ui-token-surface-muted': '#E0F2FE',
    });
  });

  it('accepts compact experience directives with defaultable fields omitted', () => {
    const directive = validateA2uiExperienceDirectiveCandidate({
      kind: 'a2ui_experience_directive',
      visual: {
        visual_profile_id: 'neutral.warm.v1',
        tokens: warmDirective.tokens,
        component_recipes: warmDirective.component_recipes,
      },
      layout: {
        density: 'comfortable',
        grouping: 'dining shortlist',
        priority_sections: ['context', 'options'],
        repeated_entity_presentation: 'cards',
      },
      content: {
        tone: 'warm dining',
        framing: 'Frame the search around dinner fit.',
        section_labels: { items: 'Dinner options' },
      },
      interaction: {
        continuation_focus: 'Refine around edited cuisine.',
      },
      constraints: {
        approved_components: ['Column', 'Row', 'Card', 'Text', 'TextField', 'Button'],
        approved_actions: ['confirm-reservation', 'refine-search'],
        contrast: 'wcag-aa',
        maxAccentColors: 2,
        noRawCss: true,
        noClassNames: true,
      },
      rationale: ['Compact directive.'],
    });

    expect(directive.visual.semantic_hints).toEqual({ imagery: [], iconography: [] });
    expect(directive.content.loading_state).toBe('Resolving context-aware surface direction.');
    expect(directive.interaction.no_side_effects_reminder).toContain('Generated actions describe UI state only');
  });

  it('allows ordinary directive prose punctuation while rejecting class/style structure', () => {
    expect(() =>
      validateA2uiExperienceDirectiveCandidate({
        ...travelExperienceDirective,
        content: {
          ...travelExperienceDirective.content,
          framing: 'Use calm pacing; keep the itinerary model-only.',
        },
        rationale: ['Normal punctuation; no CSS should be inferred.'],
      }),
    ).not.toThrow();

    expect(() =>
      validateA2uiExperienceDirectiveCandidate({
        ...travelExperienceDirective,
        className: 'invented-card',
      }),
    ).toThrow('className uses a forbidden key');
  });

  it('changes surface theme tokens without changing business intent structure', () => {
    const warmMessages = compileIssueTriageIntentToA2ui(exampleIssueTriageProfileIntent, {
      visualDirective: warmDirective,
    });
    const coolMessages = compileIssueTriageIntentToA2ui(exampleIssueTriageProfileIntent, {
      visualDirective: coolDirective,
    });

    expect(warmMessages[0]?.createSurface).toMatchObject({
      theme: {
        primaryColor: '#9A3412',
        visualProfileId: 'neutral.warm.v1',
      },
    });
    expect(coolMessages[0]?.createSurface).toMatchObject({
      theme: {
        primaryColor: '#075985',
        visualProfileId: 'neutral.cool.v1',
      },
    });
    expect(warmMessages.slice(1)).toEqual(coolMessages.slice(1));
  });

  it('rejects unknown tokens and unsupported recipes before render', () => {
    expect(() =>
      validateA2uiVisualDirectiveCandidate({
        ...warmDirective,
        tokens: { ...warmDirective.tokens, accentPrimary: 'style: red;' },
      }),
    ).toThrow('accentPrimary');

    expect(() =>
      validateA2uiVisualDirectiveCandidate({
        ...warmDirective,
        component_recipes: {
          ...warmDirective.component_recipes,
          Card: 'ornamental-card',
        },
      }),
    ).toThrow('unsupported component recipe');
  });
});
