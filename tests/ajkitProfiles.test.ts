import { afterEach, describe, expect, it, vi } from 'vitest';
import candidateReviewProfileFixture from '../shared/a2ui-generation-profiles/candidate-review/profile.fixture.json';
import restaurantProfileFixture from '../shared/a2ui-generation-profiles/restaurant/profile.fixture.json';
import travelProfileFixture from '../shared/a2ui-generation-profiles/travel/profile.fixture.json';
import {
  ajkitGenerationProfileFetchers,
  ajkitExperienceDirectiveFetchers,
  ajkitVisualDirectiveFetchers,
  clearAjkitResponseCaches,
  loadGenerationProfile,
  resolveExperienceDirective,
  resolveVisualDirective,
} from '../server/ajkitProfiles';
import type { A2uiVisualDirective } from '../shared/a2uiVisualRules';

const originalLoopback = ajkitGenerationProfileFetchers.loopback;
const originalStdio = ajkitGenerationProfileFetchers.stdio;
const originalVisualLoopback = ajkitVisualDirectiveFetchers.loopback;
const originalVisualStdio = ajkitVisualDirectiveFetchers.stdio;
const originalExperienceLoopback = ajkitExperienceDirectiveFetchers.loopback;
const originalExperienceStdio = ajkitExperienceDirectiveFetchers.stdio;
const originalRequireLoopback = process.env.A2UI_AJKIT_REQUIRE_LOOPBACK;
const originalAjkitCache = process.env.A2UI_AJKIT_CACHE;

afterEach(() => {
  ajkitGenerationProfileFetchers.loopback = originalLoopback;
  ajkitGenerationProfileFetchers.stdio = originalStdio;
  ajkitVisualDirectiveFetchers.loopback = originalVisualLoopback;
  ajkitVisualDirectiveFetchers.stdio = originalVisualStdio;
  ajkitExperienceDirectiveFetchers.loopback = originalExperienceLoopback;
  ajkitExperienceDirectiveFetchers.stdio = originalExperienceStdio;
  restoreEnv('A2UI_AJKIT_REQUIRE_LOOPBACK', originalRequireLoopback);
  restoreEnv('A2UI_AJKIT_CACHE', originalAjkitCache);
  clearAjkitResponseCaches();
  vi.restoreAllMocks();
});

describe('AJKit generation profile transport policy', () => {
  it('uses loopback HTTP first when live fetch succeeds', async () => {
    const loopback = vi.fn().mockResolvedValue(restaurantProfileFixture);
    const stdio = vi.fn().mockResolvedValue(travelProfileFixture);
    ajkitGenerationProfileFetchers.loopback = loopback;
    ajkitGenerationProfileFetchers.stdio = stdio;

    const response = await loadGenerationProfile({
      surface: 'restaurant',
      source: 'live',
      featureIntent: 'Generate a restaurant surface',
    });

    expect(response.profile.profile_id).toBe(restaurantProfileFixture.profile_id);
    expect(response.metadata.transport).toBe('loopback-http');
    expect(response.metadata.endpoint).toBe('http://127.0.0.1:8765/mcp');
    expect(loopback).toHaveBeenCalledTimes(1);
    expect(stdio).not.toHaveBeenCalled();
  });

  it('falls back to stdio when loopback HTTP fails', async () => {
    const loopback = vi.fn().mockRejectedValue(new Error('connect ECONNREFUSED'));
    const stdio = vi.fn().mockResolvedValue(candidateReviewProfileFixture);
    ajkitGenerationProfileFetchers.loopback = loopback;
    ajkitGenerationProfileFetchers.stdio = stdio;

    const response = await loadGenerationProfile({
      surface: 'candidate-review',
      source: 'live',
      featureIntent: 'Generate a hiring surface',
    });

    expect(response.profile.profile_id).toBe(candidateReviewProfileFixture.profile_id);
    expect(response.metadata.transport).toBe('stdio-fallback');
    expect(loopback).toHaveBeenCalledTimes(1);
    expect(stdio).toHaveBeenCalledTimes(1);
  });

  it('does not use stdio fallback when loopback is required', async () => {
    process.env.A2UI_AJKIT_REQUIRE_LOOPBACK = '1';
    const loopback = vi.fn().mockRejectedValue(new Error('connect ECONNREFUSED'));
    const stdio = vi.fn().mockResolvedValue(candidateReviewProfileFixture);
    ajkitGenerationProfileFetchers.loopback = loopback;
    ajkitGenerationProfileFetchers.stdio = stdio;

    await expect(
      loadGenerationProfile({
        surface: 'candidate-review',
        source: 'live',
        featureIntent: 'Generate a hiring surface',
      }),
    ).rejects.toThrow('AJKit stdio fallback disabled by A2UI_AJKIT_REQUIRE_LOOPBACK=1');

    expect(loopback).toHaveBeenCalledTimes(1);
    expect(stdio).not.toHaveBeenCalled();
  });

  it('caches successful loopback profile fetches when enabled', async () => {
    process.env.A2UI_AJKIT_CACHE = '1';
    const loopback = vi.fn().mockResolvedValue(restaurantProfileFixture);
    const stdio = vi.fn().mockResolvedValue(travelProfileFixture);
    ajkitGenerationProfileFetchers.loopback = loopback;
    ajkitGenerationProfileFetchers.stdio = stdio;

    const first = await loadGenerationProfile({
      surface: 'restaurant',
      source: 'live',
      featureIntent: 'Generate a restaurant surface',
    });
    const second = await loadGenerationProfile({
      surface: 'restaurant',
      source: 'live',
      featureIntent: 'Generate a restaurant surface',
    });

    expect(first.profile.profile_id).toBe(restaurantProfileFixture.profile_id);
    expect(second.profile.profile_id).toBe(restaurantProfileFixture.profile_id);
    expect(first.metadata.transport).toBe('loopback-http');
    expect(second.metadata.transport).toBe('loopback-http');
    expect(loopback).toHaveBeenCalledTimes(1);
    expect(stdio).not.toHaveBeenCalled();
  });

  it('fails closed when both loopback HTTP and stdio fail', async () => {
    ajkitGenerationProfileFetchers.loopback = vi.fn().mockRejectedValue(new Error('connect ECONNREFUSED'));
    ajkitGenerationProfileFetchers.stdio = vi.fn().mockRejectedValue(new Error('spawn npm ENOENT'));

    await expect(
      loadGenerationProfile({
        surface: 'travel',
        source: 'live',
        featureIntent: 'Generate a trip surface',
      }),
    ).rejects.toThrow(
      'AJKit loopback MCP failed at http://127.0.0.1:8765/mcp: connect ECONNREFUSED\nAJKit stdio fallback failed: spawn npm ENOENT',
    );
  });

  it('uses AJKit visual directive loopback resolution after profile generation', async () => {
    const directive = createDirectiveFixture('neutral.warm.v1');
    const loopback = vi.fn().mockResolvedValue(directive);
    const stdio = vi.fn().mockResolvedValue(createDirectiveFixture('neutral.cool.v1'));
    ajkitVisualDirectiveFetchers.loopback = loopback;
    ajkitVisualDirectiveFetchers.stdio = stdio;

    const response = await resolveVisualDirective({
      surface: 'restaurant',
      source: 'live',
      profileId: restaurantProfileFixture.profile_id,
      featureIntent: 'Generate a warm restaurant surface.',
      visualSignals: [
        { type: 'tone', value: 'warm', confidence: 0.8, source: { kind: 'prompt' } },
      ],
    });

    expect(response.directive.visual_profile_id).toBe('neutral.warm.v1');
    expect(response.metadata.transport).toBe('loopback-http');
    expect(response.metadata.visualProfileId).toBe('neutral.warm.v1');
    expect(loopback).toHaveBeenCalledWith(
      expect.objectContaining({
        surface: 'restaurant',
        profileId: restaurantProfileFixture.profile_id,
        visualSignals: expect.arrayContaining([expect.objectContaining({ value: 'warm' })]),
      }),
    );
    expect(stdio).not.toHaveBeenCalled();
  });

  it('fails closed when AJKit visual directive resolution is invalid', async () => {
    ajkitVisualDirectiveFetchers.loopback = vi.fn().mockRejectedValue(new Error('connect ECONNREFUSED'));
    ajkitVisualDirectiveFetchers.stdio = vi.fn().mockResolvedValue({
      ...createDirectiveFixture('neutral.warm.v1'),
      tokens: { ...createDirectiveFixture('neutral.warm.v1').tokens, accentPrimary: 'style: red;' },
    });

    await expect(
      resolveVisualDirective({
        surface: 'restaurant',
        source: 'live',
        profileId: restaurantProfileFixture.profile_id,
        featureIntent: 'Generate a warm restaurant surface.',
        visualSignals: [
          { type: 'tone', value: 'warm', confidence: 0.8, source: { kind: 'prompt' } },
        ],
      }),
    ).rejects.toThrow('accentPrimary');
  });

  it('uses an honest neutral fallback when AJKit experience directive resolution fails for named context', async () => {
    ajkitExperienceDirectiveFetchers.loopback = vi.fn().mockRejectedValue(new Error('connect ECONNREFUSED'));
    ajkitExperienceDirectiveFetchers.stdio = vi.fn().mockRejectedValue(new Error('spawn npm ENOENT'));

    const response = await resolveExperienceDirective({
      surface: 'restaurant',
      source: 'live',
      profileId: restaurantProfileFixture.profile_id,
      featureIntent: 'Find an Italian dinner near Hayes Valley.',
      intent: {
        title: 'Restaurant booking',
        cuisine: 'Italian',
        location: 'Hayes Valley',
      },
      visualSignals: [
        { type: 'affinity', value: 'cuisine:Italian', confidence: 0.7, source: { kind: 'intent', path: '/cuisine' } },
        { type: 'tone', value: 'warm', confidence: 0.8, source: { kind: 'prompt' } },
      ],
      allowedComponents: ['Column', 'Row', 'Card', 'Text', 'TextField', 'Button'],
      allowedActions: ['confirm-reservation', 'refine-search'],
    });

    expect(response.metadata.transport).toBe('validated-neutral-fallback');
    expect(response.directive.visual.visual_profile_id).toBe('neutral.default.v1');
    expect(response.directive.provenance.model_provider).toBe('fallback');
    expect(response.directive.rationale.join(' ')).toContain('No entity-specific palette');
  });

  it('keeps fallback neutral even for incident wording when AJKit resolution fails', async () => {
    ajkitExperienceDirectiveFetchers.loopback = vi.fn().mockRejectedValue(new Error('connect ECONNREFUSED'));
    ajkitExperienceDirectiveFetchers.stdio = vi.fn().mockRejectedValue(new Error('spawn npm ENOENT'));

    const response = await resolveExperienceDirective({
      surface: 'issue-triage',
      source: 'live',
      profileId: 'issue-triage.a2ui-generation-profile.v0_1',
      featureIntent: 'Coordinate an active incident response for a checkout outage right now.',
      visualSignals: [
        { type: 'urgency', value: 'live incident or emergency', confidence: 0.9, source: { kind: 'prompt' } },
      ],
      allowedComponents: ['Column', 'Row', 'Card', 'Text', 'TextField', 'Button', 'Tabs'],
      allowedActions: ['assign-owner', 'prioritize-fix', 'request-more-info'],
    });

    expect(response.metadata.transport).toBe('validated-neutral-fallback');
    expect(response.directive.visual.visual_profile_id).toBe('neutral.default.v1');
    expect(response.directive.rationale.join(' ')).toContain('validated local fallback');
    expect(response.directive.rationale.join(' ')).not.toContain('urgent safety guardrail');
  });
});

function restoreEnv(key: string, value: string | undefined) {
  if (value === undefined) {
    delete process.env[key];
  } else {
    process.env[key] = value;
  }
}

function createDirectiveFixture(visualProfileId: A2uiVisualDirective['visual_profile_id']): A2uiVisualDirective {
  return {
    version: '1.0.0',
    kind: 'a2ui_visual_directive',
    directive_id: `restaurant.a2ui-generation-profile.v0_1.${visualProfileId}`,
    visual_profile_id: visualProfileId,
    tokens: {
      accentPrimary: visualProfileId === 'neutral.cool.v1' ? '#075985' : '#9A3412',
      accentSecondary: visualProfileId === 'neutral.cool.v1' ? '#0F766E' : '#B45309',
      surface: visualProfileId === 'neutral.cool.v1' ? '#F8FAFC' : '#FFFBF5',
      surfaceMuted: visualProfileId === 'neutral.cool.v1' ? '#E0F2FE' : '#FEF3C7',
      text: visualProfileId === 'neutral.cool.v1' ? '#0F172A' : '#1C1917',
      border: visualProfileId === 'neutral.cool.v1' ? '#BAE6FD' : '#FED7AA',
      focusRing: visualProfileId === 'neutral.cool.v1' ? '#0284C7' : '#EA580C',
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
    provenance: {
      resolver_tool: 'resolve_a2ui_visual_directive',
      generation_profile_id: restaurantProfileFixture.profile_id,
    },
    rationale: [`Resolved ${visualProfileId}.`],
  };
}
