import { afterAll, describe, expect, it, vi } from 'vitest';
import type { AddressInfo } from 'node:net';
import { createApp } from '../server/index';
import { exampleRestaurantProfileIntent } from '../shared/a2ui-generation-profiles/restaurant/examples';
import restaurantProfileFixture from '../shared/a2ui-generation-profiles/restaurant/profile.fixture.json';
import { exampleTravelProfileIntent } from '../shared/a2ui-generation-profiles/travel/examples';
import travelProfileFixture from '../shared/a2ui-generation-profiles/travel/profile.fixture.json';
import { exampleEventOpsProfileIntent } from '../shared/a2ui-generation-profiles/event-ops/examples';
import eventOpsProfileFixture from '../shared/a2ui-generation-profiles/event-ops/profile.fixture.json';
import { exampleIssueTriageProfileIntent } from '../shared/a2ui-generation-profiles/issue-triage/examples';
import issueTriageProfileFixture from '../shared/a2ui-generation-profiles/issue-triage/profile.fixture.json';
import type { A2uiGenerationProfile } from '../shared/a2ui-generation-profiles/core/types';
import type {
  ExperienceDirectiveApiResponse,
  LoadGenerationProfileOptions,
  ResolveExperienceDirectiveOptions,
  ResolveVisualDirectiveOptions,
  VisualDirectiveApiResponse,
} from '../server/ajkitProfiles';
import {
  experienceDirectiveToVisualDirective,
  type A2uiExperienceDirective,
  type A2uiVisualDirective,
} from '../shared/a2uiVisualRules';
import type { EventOpsUiIntent } from '../shared/eventOpsIntent';
import type { IssueTriageUiIntent } from '../shared/issueTriageIntent';
import { parseRestaurantUiIntent, type RestaurantUiIntent } from '../shared/restaurantIntent';
import type { TravelUiIntent } from '../shared/travelIntent';

type TestProfileResponse = {
  surface: LoadGenerationProfileOptions['surface'];
  source: 'fixture' | 'live';
  profile: A2uiGenerationProfile;
  metadata: {
    fetchedAt: string;
    profileId: string;
    featureIntent: string;
    transport: 'fixture' | 'loopback-http' | 'stdio-fallback';
    endpoint?: string;
    ajkitPath?: string;
  };
};

async function listen({
  loadGenerationProfile = async () => {
    throw new Error('not used');
  },
  resolveExperienceDirective,
  resolveVisualDirective = async (options) => createDirectiveResponse(options),
  generateRestaurantIntent = async () => {
    throw new Error('not used');
  },
  generateTravelIntent = async () => exampleTravelProfileIntent,
  generateIssueTriageIntent = async () => exampleIssueTriageProfileIntent,
  generateEventOpsIntent = async () => exampleEventOpsProfileIntent,
}: {
  loadGenerationProfile?: (options: LoadGenerationProfileOptions) => Promise<TestProfileResponse>;
  resolveExperienceDirective?: (options: ResolveExperienceDirectiveOptions) => Promise<ExperienceDirectiveApiResponse>;
  resolveVisualDirective?: (options: ResolveVisualDirectiveOptions) => Promise<VisualDirectiveApiResponse>;
  generateRestaurantIntent?: (
    prompt: string,
    options?: { generationProfile?: A2uiGenerationProfile | null },
  ) => Promise<RestaurantUiIntent>;
  generateTravelIntent?: (
    prompt: string,
    options?: { generationProfile?: A2uiGenerationProfile | null },
  ) => Promise<TravelUiIntent>;
  generateIssueTriageIntent?: (
    prompt: string,
    options?: { generationProfile?: A2uiGenerationProfile | null },
  ) => Promise<IssueTriageUiIntent>;
  generateEventOpsIntent?: (
    prompt: string,
    options?: { generationProfile?: A2uiGenerationProfile | null },
  ) => Promise<EventOpsUiIntent>;
} = {}) {
  const app = createApp({
    assertLlmProviderReady: async () => {},
    generateRestaurantIntent,
    generateTravelIntent,
    generateCandidateReviewIntent: async () => {
      throw new Error('not used');
    },
    generateIssueTriageIntent,
    generateEventOpsIntent,
    generateLessonPlanIntent: async () => {
      throw new Error('not used');
    },
    generateHomeProjectIntent: async () => {
      throw new Error('not used');
    },
    loadGenerationProfile,
    resolveExperienceDirective,
    resolveVisualDirective,
    listCodexModels: async () => [
      {
        id: 'gpt-5.5',
        name: 'gpt-5.5',
        provider: 'codex-cli',
        source: 'fallback',
        defaultReasoningEffort: 'medium',
        reasoningOptions: [{ id: 'medium', label: 'Medium', default: true }],
      },
    ],
    listLmStudioModelEntries: async () => [
      {
        id: 'test-model',
        name: 'test-model',
        provider: 'lmstudio',
        source: 'fallback',
        defaultReasoningEffort: 'provider-default',
        reasoningOptions: [{ id: 'provider-default', label: 'Model default', default: true }],
      },
    ],
    defaultLlmProvider: 'lmstudio',
    codexModel: 'gpt-5.5',
    lmStudioModel: 'test-model',
    codexReasoningEffort: 'medium',
    lmStudioReasoningEffort: 'provider-default',
  });

  return new Promise<{ close: () => Promise<void>; url: string }>((resolve, reject) => {
    const server = app.listen(0, '127.0.0.1', () => {
      const address = server.address();
      if (!address || typeof address === 'string') {
        reject(new Error('Server did not expose a TCP address.'));
        return;
      }

      resolve({
        url: `http://127.0.0.1:${(address as AddressInfo).port}`,
        close: () =>
          new Promise<void>((closeResolve, closeReject) => {
            server.close((error) => (error ? closeReject(error) : closeResolve()));
          }),
      });
    });
  });
}

describe('/api/generate-ui', () => {
  const cleanup: Array<() => Promise<void>> = [];

  afterAll(async () => {
    for (const close of cleanup.reverse()) {
      await close();
    }
  });

  it('serves the local SF restaurant source dataset', async () => {
    const server = await listen();
    cleanup.push(server.close);

    const response = await fetch(`${server.url}/restaurants?city=SF`);
    const payload = (await response.json()) as {
      city: string;
      datasetId: string;
      restaurants: Array<Record<string, unknown>>;
    };

    expect(response.status).toBe(200);
    expect(payload.city).toBe('SF');
    expect(payload.datasetId).toBe('sf-restaurants.v2');
    expect(payload.restaurants).toHaveLength(500);
    expect(payload.restaurants[0]).toMatchObject({
      businessHours: expect.any(String),
      mealPeriods: expect.any(Array),
    });

    const unsupported = await fetch(`${server.url}/restaurants?city=Oakland`);
    expect(unsupported.status).toBe(400);
  });

  it('returns normalized Restaurant dataset metadata from the adapter endpoint', async () => {
    const server = await listen();
    cleanup.push(server.close);

    const response = await fetch(`${server.url}/api/datasets/restaurant?city=SF`);
    const payload = (await response.json()) as {
      status: string;
      city: string;
      datasetId: string;
      endpoint: string;
      source: string;
      sourceRecordCount: number;
      recordCount: number;
      restaurants: Array<{ name: string; area: string }>;
    };

    expect(response.status).toBe(200);
    expect(payload).toMatchObject({
      status: 'ready',
      city: 'SF',
      datasetId: 'sf-restaurants.v2',
      endpoint: '/restaurants?city=SF',
      source: 'local-source',
      sourceRecordCount: 500,
      recordCount: 4,
    });
    expect(payload.restaurants[0]).toMatchObject({
      name: 'Luna Rossa Hayes',
      area: 'Hayes Valley',
    });
  });

  it('returns explicit unavailable dataset status when the configured upstream fails', async () => {
    const previousBaseUrl = process.env.A2UI_DATA_API_BASE_URL;
    process.env.A2UI_DATA_API_BASE_URL = 'http://127.0.0.1:1';
    const server = await listen();
    cleanup.push(server.close);

    try {
      const response = await fetch(`${server.url}/api/datasets/restaurant?city=SF`);
      const payload = (await response.json()) as {
        status: string;
        endpoint: string;
        source: string;
        error: string;
        warnings: string[];
      };

      expect(response.status).toBe(502);
      expect(payload.status).toBe('unavailable');
      expect(payload.source).toBe('http');
      expect(payload.endpoint).toBe('http://127.0.0.1:1/restaurants?city=SF');
      expect(payload.error).toBeTruthy();
      expect(payload.warnings[0]).toContain('restaurant-dataset-unavailable');
    } finally {
      if (previousBaseUrl === undefined) {
        delete process.env.A2UI_DATA_API_BASE_URL;
      } else {
        process.env.A2UI_DATA_API_BASE_URL = previousBaseUrl;
      }
    }
  });

  it('blocks Restaurant generation when the dataset upstream is unavailable', async () => {
    const previousBaseUrl = process.env.A2UI_DATA_API_BASE_URL;
    process.env.A2UI_DATA_API_BASE_URL = 'http://127.0.0.1:1';
    const generateRestaurantIntent = vi.fn(async (): Promise<RestaurantUiIntent> => exampleRestaurantProfileIntent);
    const server = await listen({ generateRestaurantIntent });
    cleanup.push(server.close);

    try {
      const response = await fetch(`${server.url}/api/generate-ui`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          experiment: 'restaurant',
          prompt: 'Book a table for 2 tomorrow at 7 near Hayes Valley for Italian food.',
        }),
      });
      const payload = (await response.json()) as { error: string; intent?: unknown; a2uiMessages?: unknown };

      expect(response.status).toBe(502);
      expect(payload.error).toContain('Restaurant dataset unavailable');
      expect(payload.intent).toBeUndefined();
      expect(payload.a2uiMessages).toBeUndefined();
      expect(generateRestaurantIntent).not.toHaveBeenCalled();
    } finally {
      if (previousBaseUrl === undefined) {
        delete process.env.A2UI_DATA_API_BASE_URL;
      } else {
        process.env.A2UI_DATA_API_BASE_URL = previousBaseUrl;
      }
    }
  });

  it('accepts issue-triage and returns compiled messages', async () => {
    const server = await listen();
    cleanup.push(server.close);

    const response = await fetch(`${server.url}/api/generate-ui`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        experiment: 'issue-triage',
        prompt: 'Triage the highest-risk payments bugs before release cut.',
      }),
    });
    const payload = (await response.json()) as {
      experiment: string;
      intent: { title: string };
      a2uiMessages: Array<Record<string, unknown>>;
      metrics: { model: string };
      warnings: string[];
    };

    expect(response.status).toBe(200);
    expect(payload.experiment).toBe('issue-triage');
    expect(payload.intent.title).toBe(exampleIssueTriageProfileIntent.title);
    expect(payload.a2uiMessages).toHaveLength(4);
    expect(payload.metrics.model).toBe('test-model');
    expect(payload).toMatchObject({ ajkitMcpEnabled: false });
    expect(payload.warnings).toEqual([
      'AJKit MCP is disabled; this is baseline mode without live profile governance.',
    ]);
  });

  it('passes drawer-selected Codex provider and model into intent generation', async () => {
    const generateIssueTriageIntent = vi.fn(async () => exampleIssueTriageProfileIntent);
    const server = await listen({ generateIssueTriageIntent });
    cleanup.push(server.close);

    const response = await fetch(`${server.url}/api/generate-ui`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        experiment: 'issue-triage',
        prompt: 'Triage the highest-risk payments bugs before release cut.',
        llmProvider: 'codex-cli',
        codexModel: 'gpt-5.4',
        codexReasoningEffort: 'xhigh',
      }),
    });
    const payload = (await response.json()) as {
      llmProvider: string;
      llmModel: string;
      llmReasoningEffort: string;
      metrics: { provider: string; model: string; reasoningEffort: string };
    };

    expect(response.status).toBe(200);
    expect(generateIssueTriageIntent).toHaveBeenCalledWith(
      'Triage the highest-risk payments bugs before release cut.',
      expect.objectContaining({
        llmProvider: 'codex-cli',
        codexModel: 'gpt-5.4',
        codexReasoningEffort: 'xhigh',
      }),
    );
    expect(payload.llmProvider).toBe('codex-cli');
    expect(payload.llmModel).toBe('gpt-5.4');
    expect(payload.llmReasoningEffort).toBe('xhigh');
    expect(payload.metrics).toMatchObject({ provider: 'codex-cli', model: 'gpt-5.4', reasoningEffort: 'xhigh' });
  });

  it('overlays Restaurant generation with the local SF dataset before compilation', async () => {
    const generateRestaurantIntent = vi.fn(async (): Promise<RestaurantUiIntent> => ({
      ...exampleRestaurantProfileIntent,
      restaurants: [
        {
          id: 'invented-model-place',
          name: 'Invented Model Place',
          cuisine: 'Italian',
          area: 'Hayes Valley',
          availability: 'model-only',
          note: 'This should be replaced by API data.',
        },
      ],
    }));
    const server = await listen({ generateRestaurantIntent });
    cleanup.push(server.close);

    const response = await fetch(`${server.url}/api/generate-ui`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        experiment: 'restaurant',
        prompt: 'Book a table for 2 tomorrow at 7 near Hayes Valley for Italian food.',
      }),
    });
    const payload = (await response.json()) as {
      intent: RestaurantUiIntent;
      restaurantDataset: { status: string; city: string; recordCount: number; sourceRecordCount: number };
      a2uiMessages: Array<Record<string, unknown>>;
      metrics: { stages: Record<string, number> };
    };

    expect(response.status).toBe(200);
    expect(generateRestaurantIntent).toHaveBeenCalledTimes(1);
    expect(payload.restaurantDataset).toMatchObject({ status: 'ready', city: 'SF', recordCount: 500, sourceRecordCount: 500 });
    expect(payload.intent.restaurants.map((restaurant) => restaurant.name)).toEqual([
      'Luna Rossa Hayes',
    ]);
    expect(JSON.stringify(payload.intent.restaurants)).not.toContain('Invented Model Place');
    expect(JSON.stringify(payload.a2uiMessages)).toContain('Luna Rossa Hayes');
    expect(payload.metrics.stages.restaurantDatasetMs).toEqual(expect.any(Number));
  });

  it('uses live AJKit profile validation when requested', async () => {
    const loadGenerationProfile = vi.fn(async (options: LoadGenerationProfileOptions) => createProfileResponse(options));
    const resolveExperienceDirective = vi.fn(async (options: ResolveExperienceDirectiveOptions) => createExperienceDirectiveResponse(options));
    const generateIssueTriageIntent = vi.fn(async () => exampleIssueTriageProfileIntent);
    const server = await listen({ loadGenerationProfile, resolveExperienceDirective, generateIssueTriageIntent });
    cleanup.push(server.close);

    const response = await fetch(`${server.url}/api/generate-ui`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        experiment: 'issue-triage',
        prompt: 'Triage high-risk payments blockers before the Friday release cut as routine release planning.',
        ajkitMcpEnabled: true,
      }),
    });
    const payload = (await response.json()) as {
      ajkitMcpEnabled: boolean;
      profileValidation: {
        intent: { status: string };
        messages: { status: string };
      };
      profileSource: string;
      profileSurface: string;
      profileMetadata: { transport: string; endpoint?: string };
      profileVisualRules: { recipe_id: string };
      visualSignals: Array<{ type: string; value: string }>;
      experienceDirective: A2uiExperienceDirective;
      experienceDirectiveMetadata: { transport: string; visualProfileId: string };
      visualDirective: A2uiVisualDirective;
      visualDirectiveMetadata: { transport: string; visualProfileId: string };
      profileUsedForGeneration: boolean;
      a2uiMessages: Array<Record<string, unknown>>;
    };

    expect(response.status).toBe(200);
    expect(loadGenerationProfile).toHaveBeenCalledWith({
      surface: 'issue-triage',
      source: 'live',
      featureIntent: 'Triage high-risk payments blockers before the Friday release cut as routine release planning.',
    });
    expect(generateIssueTriageIntent).toHaveBeenCalledWith(
      'Triage high-risk payments blockers before the Friday release cut as routine release planning.',
      expect.objectContaining({
        generationProfile: expect.objectContaining({ profile_id: 'issue-triage.a2ui-generation-profile.v0_1' }),
        llmProvider: 'lmstudio',
        lmStudioModel: 'test-model',
      }),
    );
    expect(resolveExperienceDirective).toHaveBeenCalledWith(expect.objectContaining({
      surface: 'issue-triage',
      source: 'live',
      profileId: 'issue-triage.a2ui-generation-profile.v0_1',
      featureIntent: 'Triage high-risk payments blockers before the Friday release cut as routine release planning.',
      intent: expect.objectContaining({ title: exampleIssueTriageProfileIntent.title }),
      environment: expect.objectContaining({
        interaction: 'initial',
        renderer: 'a2ui-react-v0.9',
      }),
      allowedComponents: expect.arrayContaining(['Column', 'Row', 'Card', 'Text', 'TextField', 'Button', 'Tabs']),
      allowedActions: ['assign-owner', 'prioritize-fix', 'request-more-info'],
      visualSignals: expect.any(Array),
    }));
    expect(loadGenerationProfile.mock.invocationCallOrder[0]).toBeLessThan(
      resolveExperienceDirective.mock.invocationCallOrder[0] ?? Number.POSITIVE_INFINITY,
    );
    expect(payload.ajkitMcpEnabled).toBe(true);
    expect(payload.profileSource).toBe('live');
    expect(payload.profileSurface).toBe('issue-triage');
    expect(payload.profileMetadata.transport).toBe('loopback-http');
    expect(payload.profileMetadata.endpoint).toBe('http://127.0.0.1:8765/mcp');
    expect(payload.profileVisualRules.recipe_id).toBe('elevated-consistent-v1');
    expect(payload.visualSignals.some((signal) => signal.type === 'environment')).toBe(true);
    expect(payload.experienceDirective.kind).toBe('a2ui_experience_directive');
    expect(payload.experienceDirectiveMetadata.visualProfileId).toBe('neutral.default.v1');
    expect(payload.visualDirective.visual_profile_id).toBe('neutral.default.v1');
    expect(payload.visualDirectiveMetadata.visualProfileId).toBe('neutral.default.v1');
    expect(payload.profileUsedForGeneration).toBe(true);
    expect(payload.profileValidation.intent.status).toBe('pass');
    expect(payload.profileValidation.messages.status).toBe('pass');
    expect(payload.a2uiMessages[0]?.createSurface).toMatchObject({
      theme: {
        primaryColor: '#111111',
        agentDisplayName: 'AJKit',
        visualProfileId: 'neutral.default.v1',
      },
    });
  });

  it('returns AJKit style preview tokens without generating product content', async () => {
    const loadGenerationProfile = vi.fn(async (options: LoadGenerationProfileOptions) => createProfileResponse(options));
    const resolveExperienceDirective = vi.fn(async (options: ResolveExperienceDirectiveOptions) => createExperienceDirectiveResponse(options));
    const generateRestaurantIntent = vi.fn(async () => exampleRestaurantProfileIntent);
    const server = await listen({ loadGenerationProfile, resolveExperienceDirective, generateRestaurantIntent });
    cleanup.push(server.close);

    const response = await fetch(`${server.url}/api/ajkit/style-preview`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ experiment: 'restaurant' }),
    });
    const payload = (await response.json()) as {
      experiment: string;
      profileSource: string;
      profileSurface: string;
      profileMetadata: { transport: string; featureIntent: string };
      experienceDirective: A2uiExperienceDirective;
      experienceDirectiveMetadata: { transport: string };
      visualDirective: A2uiVisualDirective;
      authorityPacket: { surface: string; transport: string; validation: { status: string } };
      warnings: string[];
      metrics: { stages: Record<string, number> };
      intent?: unknown;
      a2uiMessages?: unknown;
      profileValidation?: unknown;
    };

    expect(response.status).toBe(200);
    expect(loadGenerationProfile).toHaveBeenCalledWith({
      surface: 'restaurant',
      source: 'live',
      featureIntent: expect.stringContaining('Preview AJKit style tokens'),
    });
    expect(resolveExperienceDirective).toHaveBeenCalledWith(expect.objectContaining({
      surface: 'restaurant',
      source: 'live',
      profileId: 'restaurant.a2ui-generation-profile.v0_1',
      featureIntent: expect.stringContaining('idle Restaurant A2UI surface'),
      intent: {
        kind: 'a2ui_style_token_preview',
        surface: 'restaurant',
        contentState: 'empty-before-generation',
      },
      environment: {
        interaction: 'style-preview',
        renderer: 'a2ui-react-v0.9',
        previewOnly: true,
      },
      allowedActions: ['confirm-reservation', 'refine-search'],
    }));
    expect(generateRestaurantIntent).not.toHaveBeenCalled();
    expect(payload.experiment).toBe('restaurant');
    expect(payload.profileSource).toBe('live');
    expect(payload.profileSurface).toBe('restaurant');
    expect(payload.profileMetadata.transport).toBe('loopback-http');
    expect(payload.experienceDirective.kind).toBe('a2ui_experience_directive');
    expect(payload.experienceDirectiveMetadata.transport).toBe('loopback-http');
    expect(payload.visualDirective.tokens.accentPrimary).toBe('#111111');
    expect(payload.authorityPacket).toMatchObject({
      surface: 'restaurant',
      transport: 'loopback-http',
      validation: { status: 'pass' },
    });
    expect(payload.warnings).toEqual([]);
    expect(payload.metrics.stages).toMatchObject({
      ajkitProfileMs: expect.any(Number),
      experienceDirectiveMs: expect.any(Number),
    });
    expect(payload.intent).toBeUndefined();
    expect(payload.a2uiMessages).toBeUndefined();
    expect(payload.profileValidation).toBeUndefined();
  });

  it('surfaces AJKit style preview fallback warnings without profile validation', async () => {
    const loadGenerationProfile = vi.fn(async (options: LoadGenerationProfileOptions) => createProfileResponse(options));
    const resolveExperienceDirective = vi.fn(async (options: ResolveExperienceDirectiveOptions) => {
      const response = createExperienceDirectiveResponse(options);
      const directive = JSON.parse(JSON.stringify(response.directive)) as A2uiExperienceDirective;
      directive.provenance.model_provider = 'fallback';
      directive.provenance.model = 'validated-neutral-fallback';
      directive.provenance.fallback_reason = 'LM Studio directive JSON repair failed after 2 attempts';
      const authorityPacket = directive.provenance.authority_packet as Record<string, unknown>;
      directive.provenance.authority_packet = {
        ...authorityPacket,
        transport: 'validated-neutral-fallback',
        directive: {
          ...(authorityPacket.directive as Record<string, unknown>),
          provider: 'fallback',
          model: 'validated-neutral-fallback',
          fallback: true,
          fallbackReason: 'LM Studio directive JSON repair failed after 2 attempts',
          attempts: 2,
        },
      };

      return {
        ...response,
        directive,
        metadata: {
          ...response.metadata,
          transport: 'validated-neutral-fallback' as const,
          fallbackReason: 'LM Studio directive JSON repair failed after 2 attempts',
        },
      };
    });
    const server = await listen({ loadGenerationProfile, resolveExperienceDirective });
    cleanup.push(server.close);

    const response = await fetch(`${server.url}/api/ajkit/style-preview`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ experiment: 'restaurant' }),
    });
    const payload = (await response.json()) as {
      experienceDirectiveMetadata: { transport: string; fallbackReason?: string };
      authorityPacket: { transport: string; directive: { provider: string; fallback: boolean } };
      warnings: string[];
      profileValidation?: unknown;
    };

    expect(response.status).toBe(200);
    expect(payload.experienceDirectiveMetadata.transport).toBe('validated-neutral-fallback');
    expect(payload.authorityPacket).toMatchObject({
      transport: 'validated-neutral-fallback',
      directive: {
        provider: 'fallback',
        fallback: true,
      },
    });
    expect(payload.warnings.some((warning) => warning.startsWith('style-preview-fallback:'))).toBe(true);
    expect(payload.warnings.join(' ')).toContain('LM Studio directive JSON repair failed after 2 attempts');
    expect(payload.profileValidation).toBeUndefined();
  });

  it('preserves restaurant refine-search when AJKit visual emphasis is active', async () => {
    const loadGenerationProfile = vi.fn(async (options: LoadGenerationProfileOptions) => createProfileResponse(options));
    const generateRestaurantIntent = vi.fn(async (): Promise<RestaurantUiIntent> => ({
      ...exampleRestaurantProfileIntent,
      primaryActions: [{ id: 'confirm-reservation', label: 'Confirm reservation' }],
    }));
    const server = await listen({ loadGenerationProfile, generateRestaurantIntent });
    cleanup.push(server.close);

    const response = await fetch(`${server.url}/api/generate-ui`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        experiment: 'restaurant',
        prompt: 'Book a table for 2 tomorrow at 7 near Japanese food.',
        ajkitMcpEnabled: true,
      }),
    });
    const payload = (await response.json()) as {
      intent: { primaryActions: Array<{ id: string; label: string }> };
      profileValidation: { intent: { status: string }; messages: { status: string } };
      a2uiMessages: Array<Record<string, unknown>>;
    };

    expect(response.status).toBe(200);
    expect(payload.intent.primaryActions).toEqual([
      { id: 'confirm-reservation', label: 'Confirm reservation' },
      { id: 'refine-search', label: 'Refine search' },
    ]);
    expect(JSON.stringify(payload.a2uiMessages)).toContain('action-refine-search');
    expect(payload.profileValidation.intent.status).toBe('pass');
    expect(payload.profileValidation.messages.status).toBe('pass');
  });

  it('normalizes raw restaurant operation copy and uses SF dataset location before rendering', async () => {
    const loadGenerationProfile = vi.fn(async (options: LoadGenerationProfileOptions) => createProfileResponse(options));
    const generateRestaurantIntent = vi.fn(async (): Promise<RestaurantUiIntent> => ({
      ...exampleRestaurantProfileIntent,
      title: 'confirm-reservation',
      summary: 'book_table',
      cuisine: 'italian',
      location: 'near user location (implicit)',
      restaurants: [
        {
          id: 'italian-trattoria-001',
          name: 'italian-trattoria-001',
          cuisine: 'italian',
          area: 'near user location',
          availability: 'available',
          note: 'Highly rated Italian spot.',
        },
      ],
      primaryActions: [{ id: 'confirm-reservation', label: 'confirm-reservation' }],
    }));
    const server = await listen({ loadGenerationProfile, generateRestaurantIntent });
    cleanup.push(server.close);

    const response = await fetch(`${server.url}/api/generate-ui`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        experiment: 'restaurant',
        prompt: 'Book a table for 2 tomorrow at 7 near Italian food.',
        ajkitMcpEnabled: true,
      }),
    });
    const payload = (await response.json()) as {
      intent: RestaurantUiIntent;
      a2uiMessages: Array<Record<string, unknown>>;
      profileValidation: { intent: { status: string }; messages: { status: string } };
    };

    expect(response.status).toBe(200);
    expect(payload.intent).toMatchObject({
      title: 'Italian dinner near San Francisco',
      summary: 'Book a table for 2 at tomorrow at 7 PM near San Francisco.',
      cuisine: 'Italian',
      location: 'San Francisco',
      primaryActions: [
        { id: 'confirm-reservation', label: 'Confirm reservation' },
        { id: 'refine-search', label: 'Refine search' },
      ],
    });
    expect(payload.intent.restaurants).toEqual([
      {
        id: 'luna-rossa-hayes',
        name: 'Luna Rossa Hayes',
        cuisine: 'Italian',
        area: 'Hayes Valley',
        availability: 'Tables at 7:00 PM',
        note: 'Pasta-focused neighborhood dining room with a relaxed dinner setting.',
      },
      {
        id: 'north-beach-osteria',
        name: 'North Beach Osteria',
        cuisine: 'Italian',
        area: 'North Beach',
        availability: 'Later seatings available',
        note: 'Classic red-sauce comfort, antipasti, and shareable seasonal mains.',
      },
      {
        id: 'mission-pasta-room',
        name: 'Mission Pasta Room',
        cuisine: 'Italian',
        area: 'Mission District',
        availability: 'Limited 7:15 PM tables',
        note: 'Handmade pasta, low-intervention wines, and a lively room.',
      },
      {
        id: 'presidio-heights-italian-risotto-room',
        name: 'Presidio Risotto Room',
        cuisine: 'Italian',
        area: 'Presidio Heights',
        availability: 'Typical service: Mon-Thu 5:00 PM-10:00 PM; Fri-Sat 5:00 PM-11:00 PM; Sun 4:00 PM-9:00 PM',
        note: 'Handmade pasta, seasonal antipasti, and relaxed dinner pacing. Synthetic local API candidate for italian in Presidio Heights.',
      },
    ]);
    const renderedPayload = JSON.stringify(payload.a2uiMessages);
    expect(renderedPayload).toContain('Italian dinner near San Francisco');
    expect(renderedPayload).toContain('Luna Rossa Hayes');
    expect(renderedPayload).not.toContain('"confirm-reservation","variant":"h1"');
    expect(renderedPayload).not.toContain('book_table');
    expect(profileValidationPassed(payload.profileValidation)).toBe(true);
  });

  it('makes restaurant confirm continuations visibly useful without external side effects', async () => {
    const loadGenerationProfile = vi.fn(async (options: LoadGenerationProfileOptions) => createProfileResponse(options));
    const resolveExperienceDirective = vi.fn(async (options: ResolveExperienceDirectiveOptions) => createExperienceDirectiveResponse(options));
    const generateRestaurantIntent = vi.fn(async (): Promise<RestaurantUiIntent> => exampleRestaurantProfileIntent);
    const server = await listen({ loadGenerationProfile, resolveExperienceDirective, generateRestaurantIntent });
    cleanup.push(server.close);

    const response = await fetch(`${server.url}/api/generate-ui`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        experiment: 'restaurant',
        prompt: 'Continue Restaurant after client action "confirm-reservation".',
        ajkitMcpEnabled: true,
        actionContext: {
          __a2uiAction: {
            name: 'confirm-reservation',
            sourceComponentId: 'action-confirm-reservation',
            surfaceId: 'restaurant-booking',
          },
          booking: {
            partySize: '2',
            dateTime: 'tomorrow at 7pm',
            cuisine: 'Italian',
            location: 'Hayes Valley',
          },
          restaurants: exampleRestaurantProfileIntent.restaurants,
        },
      }),
    });
    const payload = (await response.json()) as {
      intent: RestaurantUiIntent;
      a2uiMessages: Array<Record<string, unknown>>;
      continuationCoherence: { status: string };
      profileValidation: { intent: { status: string }; messages: { status: string } };
      metrics: { stages: Record<string, number> };
      warnings: string[];
    };

    expect(response.status).toBe(200);
    expect(payload.intent.title).toBe('Reservation confirmation ready');
    expect(payload.intent.summary).toContain('No external reservation system has been changed');
    expect(payload.intent.restaurants[0]?.availability).toBe('confirmation ready');
    expect(JSON.stringify(payload.a2uiMessages)).toContain('Confirmation is ready in this generated UI state');
    expect(payload.continuationCoherence.status).toBe('coherent');
    expect(profileValidationPassed(payload.profileValidation)).toBe(true);
    expect(payload.metrics.stages).toMatchObject({
      ajkitProfileMs: expect.any(Number),
      providerReadyMs: expect.any(Number),
      intentMs: expect.any(Number),
      prepareIntentMs: expect.any(Number),
      compileDirectiveMs: expect.any(Number),
      experienceDirectiveMs: expect.any(Number),
      compileMessagesMs: expect.any(Number),
    });
    expect(payload.warnings).toEqual([]);
  });

  it('sends edited action context to AJKit and overlays stale generated intent before compilation', async () => {
    const loadGenerationProfile = vi.fn(async (options: LoadGenerationProfileOptions) => createProfileResponse(options));
    const resolveExperienceDirective = vi.fn(async (options: ResolveExperienceDirectiveOptions) => createExperienceDirectiveResponse(options));
    const generateRestaurantIntent = vi.fn(async (prompt: string): Promise<RestaurantUiIntent> => {
      if (prompt.includes('Repair restaurant continuation coherence')) {
        return {
          ...exampleRestaurantProfileIntent,
          cuisine: 'Japanese',
          restaurants: [
            {
              id: 'izakaya-hayes',
              name: 'Izakaya Hayes',
              cuisine: 'Japanese',
              area: 'near the user',
              availability: 'medium',
              note: 'counter seating and small plates',
            },
            {
              id: 'sushi-corner',
              name: 'Sushi Corner',
              cuisine: 'Japanese',
              area: 'near the user',
              availability: 'high',
              note: 'quiet table options',
            },
          ],
        };
      }

      return {
        ...exampleRestaurantProfileIntent,
        cuisine: 'Italian',
        restaurants: exampleRestaurantProfileIntent.restaurants.map((restaurant) => ({
          ...restaurant,
          cuisine: 'Italian',
        })),
      };
    });
    const server = await listen({ loadGenerationProfile, resolveExperienceDirective, generateRestaurantIntent });
    cleanup.push(server.close);

    const response = await fetch(`${server.url}/api/generate-ui`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        experiment: 'restaurant',
        prompt: 'Continue after refine search.',
        ajkitMcpEnabled: true,
        actionContext: {
          booking: {
            partySize: '3',
            dateTime: 'Saturday at 6pm',
            cuisine: 'Japanese',
            location: 'near the user',
          },
        },
      }),
    });
    const payload = (await response.json()) as {
      intent: {
        partySize: number;
        dateTime: string;
        cuisine: string;
        location: string;
        restaurants: Array<{ cuisine: string; name: string }>;
      };
      visualSignals: Array<{ source: { kind: string; path?: string }; value: string }>;
      profileValidation: { intent: { status: string }; messages: { status: string } };
      continuationCoherence: { status: string; repairAttempts: number };
    };

    expect(response.status).toBe(200);
    expect(payload.intent).toMatchObject({
      partySize: 3,
      dateTime: 'Saturday at 6pm',
      cuisine: 'Japanese',
      location: 'near the user',
    });
    expect(generateRestaurantIntent).toHaveBeenCalledTimes(1);
    expect(payload.continuationCoherence).toMatchObject({ status: 'coherent', repairAttempts: 0 });
    expect(payload.intent.restaurants.every((restaurant) => restaurant.cuisine === 'Japanese')).toBe(true);
    expect(JSON.stringify(payload.intent.restaurants).toLowerCase()).not.toContain('italian');
    expect(resolveExperienceDirective).toHaveBeenCalledWith(expect.objectContaining({
      surface: 'restaurant',
      featureIntent: expect.stringContaining('booking.cuisine=Japanese'),
      actionContext: expect.objectContaining({
        booking: expect.objectContaining({ cuisine: 'Japanese' }),
      }),
      intent: expect.objectContaining({ cuisine: 'Japanese' }),
      environment: expect.objectContaining({
        interaction: 'continuation',
        renderer: 'a2ui-react-v0.9',
        actionContextAuthority: 'authoritative-user-runtime-context',
        actionContextSummary: expect.arrayContaining(['booking.cuisine=Japanese']),
      }),
      visualSignals: expect.arrayContaining([
        expect.objectContaining({
          source: { kind: 'action', path: '/booking/cuisine' },
          value: 'context:Japanese',
        }),
      ]),
    }));
    expect(payload.visualSignals).toEqual(expect.arrayContaining([
      expect.objectContaining({ value: 'context:Japanese' }),
    ]));
    expect(payload.profileValidation.intent.status).toBe('pass');
    expect(payload.profileValidation.messages.status).toBe('pass');
  });

  it('uses the SF dataset overlay before repeated-entity repair is needed', async () => {
    const loadGenerationProfile = vi.fn(async (options: LoadGenerationProfileOptions) => createProfileResponse(options));
    const staleItalianIntent = {
      ...exampleRestaurantProfileIntent,
      cuisine: 'Italian',
      restaurants: exampleRestaurantProfileIntent.restaurants.map((restaurant) => ({
        ...restaurant,
        cuisine: 'Italian',
      })),
    };
    const generateRestaurantIntent = vi.fn(async (): Promise<RestaurantUiIntent> => staleItalianIntent);
    const server = await listen({ loadGenerationProfile, generateRestaurantIntent });
    cleanup.push(server.close);

    const response = await fetch(`${server.url}/api/generate-ui`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        experiment: 'restaurant',
        prompt: 'Continue after refine search.',
        ajkitMcpEnabled: true,
        actionContext: {
          booking: {
            partySize: '3',
            dateTime: 'Saturday at 6pm',
            cuisine: 'Japanese',
            location: 'near the user',
          },
        },
      }),
    });
    const payload = (await response.json()) as {
      continuationCoherence: { status: string; repairAttempts: number };
      intent: { restaurants: Array<{ cuisine: string }> };
    };

    expect(response.status).toBe(200);
    expect(generateRestaurantIntent).toHaveBeenCalledTimes(1);
    expect(payload.continuationCoherence).toMatchObject({ status: 'coherent', repairAttempts: 0 });
    expect(payload.intent.restaurants.every((restaurant) => restaurant.cuisine === 'Japanese')).toBe(true);
  });

  it('uses the SF dataset overlay instead of stale action-context restaurant candidates', async () => {
    const loadGenerationProfile = vi.fn(async (options: LoadGenerationProfileOptions) => createProfileResponse(options));
    const staleItalianIntent = {
      ...exampleRestaurantProfileIntent,
      cuisine: 'Italian',
      restaurants: exampleRestaurantProfileIntent.restaurants.map((restaurant) => ({
        ...restaurant,
        cuisine: 'Italian',
      })),
    };
    const generateRestaurantIntent = vi.fn(async (): Promise<RestaurantUiIntent> => staleItalianIntent);
    const server = await listen({ loadGenerationProfile, generateRestaurantIntent });
    cleanup.push(server.close);

    const response = await fetch(`${server.url}/api/generate-ui`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        experiment: 'restaurant',
        prompt: 'Continue after refine search.',
        ajkitMcpEnabled: true,
        actionContext: {
          booking: {
            partySize: '3',
            dateTime: 'Saturday at 6pm',
            cuisine: 'Japanese',
            location: 'near the user',
          },
          restaurants: [{ id: 'old', name: 'Old trattoria', cuisine: 'Italian' }],
        },
      }),
    });
    const payload = (await response.json()) as {
      error?: string;
      intent: { kind?: string; restaurants: Array<{ cuisine: string; name: string }> };
      a2uiMessages: Array<Record<string, unknown>>;
      continuationCoherence: {
        status: string;
        repairAttempts: number;
        userMessage?: string;
        suppressedPaths: string[];
      };
    };
    const serializedMessages = JSON.stringify(payload.a2uiMessages);

    expect(response.status).toBe(200);
    expect(payload.error).toBeUndefined();
    expect(generateRestaurantIntent).toHaveBeenCalledTimes(1);
    expect(payload.intent.kind).toBeUndefined();
    expect(payload.intent.restaurants.every((restaurant) => restaurant.cuisine === 'Japanese')).toBe(true);
    expect(payload.continuationCoherence).toMatchObject({
      status: 'coherent',
      repairAttempts: 0,
    });
    expect(payload.continuationCoherence.suppressedPaths).toEqual([]);
    expect(serializedMessages).toContain('Rintaro Market Table');
    expect(serializedMessages).toContain('Japanese');
    expect(serializedMessages).not.toContain('Italian');
    expect(serializedMessages).not.toContain('Old trattoria');
  });

  it('lets edited Restaurant location override the original prompt during continuation', async () => {
    const loadGenerationProfile = vi.fn(async (options: LoadGenerationProfileOptions) => createProfileResponse(options));
    const generateRestaurantIntent = vi.fn(async (): Promise<RestaurantUiIntent> => ({
      ...exampleRestaurantProfileIntent,
      title: 'Dinner near Hayes Valley',
      summary: 'A two-person Italian reservation for tomorrow evening near Hayes Valley.',
      location: 'Hayes Valley',
      restaurants: exampleRestaurantProfileIntent.restaurants,
    }));
    const server = await listen({ loadGenerationProfile, generateRestaurantIntent });
    cleanup.push(server.close);

    const response = await fetch(`${server.url}/api/generate-ui`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        experiment: 'restaurant',
        prompt: [
          'Continue Restaurant after client action "refine-search".',
          'Original request: Book a table for 2 tomorrow at 7 near Hayes Valley for Italian food.',
          'Rules: actionContext is authoritative.',
        ].join('\n'),
        ajkitMcpEnabled: true,
        actionContext: {
          __a2uiAction: {
            name: 'refine-search',
            sourceComponentId: 'action-refine-search',
            surfaceId: 'restaurant-booking',
          },
          booking: {
            partySize: '2',
            dateTime: 'tomorrow at 7 PM',
            cuisine: 'Italian',
            location: 'Nob Hill',
          },
          restaurants: exampleRestaurantProfileIntent.restaurants,
        },
      }),
    });
    const payload = (await response.json()) as {
      intent: RestaurantUiIntent;
      a2uiMessages: Array<Record<string, unknown>>;
      continuationCoherence: { status: string; repairAttempts: number; suppressedPaths: string[] };
    };
    const serializedMessages = JSON.stringify(payload.a2uiMessages);

    expect(response.status).toBe(200);
    expect(payload.intent).toMatchObject({
      title: 'Italian dinner near Nob Hill',
      summary: 'Book a table for 2 at tomorrow at 7 PM near Nob Hill.',
      location: 'Nob Hill',
    });
    expect(payload.intent.restaurants).toEqual([
      {
        id: 'nob-hill-italian-trattoria',
        name: 'Nob Hill Trattoria',
        cuisine: 'Italian',
        area: 'Nob Hill',
        availability: 'Typical service: Mon-Thu 5:00 PM-10:00 PM; Fri-Sat 5:00 PM-11:00 PM; Sun 4:00 PM-9:00 PM',
        note: 'Handmade pasta, seasonal antipasti, and relaxed dinner pacing. Synthetic local API candidate for italian in Nob Hill.',
      },
    ]);
    expect(payload.continuationCoherence).toMatchObject({ status: 'coherent', repairAttempts: 0 });
    expect(payload.continuationCoherence.suppressedPaths).toEqual([]);
    expect(serializedMessages).toContain('Nob Hill');
    expect(serializedMessages).not.toContain('Dinner near Hayes Valley');
    expect(serializedMessages).not.toContain('A two-person Italian reservation for tomorrow evening near Hayes Valley');
  });

  it('shows a no-match dataset state instead of suppressing unsupported cuisine continuations', async () => {
    const loadGenerationProfile = vi.fn(async (options: LoadGenerationProfileOptions) => createProfileResponse(options));
    const generateRestaurantIntent = vi.fn(async (): Promise<RestaurantUiIntent> => ({
      ...exampleRestaurantProfileIntent,
      cuisine: 'Italian',
      restaurants: exampleRestaurantProfileIntent.restaurants,
    }));
    const server = await listen({ loadGenerationProfile, generateRestaurantIntent });
    cleanup.push(server.close);

    const response = await fetch(`${server.url}/api/generate-ui`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        experiment: 'restaurant',
        prompt: 'Continue after refine search.',
        ajkitMcpEnabled: true,
        actionContext: {
          booking: {
            partySize: '3',
            dateTime: 'Saturday at 6pm',
            cuisine: 'Cajun',
            location: 'near the user',
          },
          restaurants: exampleRestaurantProfileIntent.restaurants,
        },
      }),
    });
    const payload = (await response.json()) as {
      intent: RestaurantUiIntent;
      a2uiMessages: Array<Record<string, unknown>>;
      continuationCoherence: { status: string; repairAttempts: number; suppressedPaths: string[] };
    };
    const serializedMessages = JSON.stringify(payload.a2uiMessages);

    expect(response.status).toBe(200);
    expect(generateRestaurantIntent).toHaveBeenCalledTimes(1);
    expect(payload.intent.cuisine).toBe('Cajun');
    expect(payload.intent.restaurants).toEqual([
      {
        id: 'cajun-san-francisco-no-local-api-matches',
        name: 'No local Cajun matches near San Francisco',
        cuisine: 'Cajun',
        area: 'San Francisco',
        availability: 'No verified availability',
        note: 'The local SF restaurant dataset has no matching candidates for this search yet. Refine the search or add rows to the dataset.',
      },
    ]);
    expect(payload.continuationCoherence).toMatchObject({ status: 'coherent', repairAttempts: 0 });
    expect(payload.continuationCoherence.suppressedPaths).toEqual([]);
    expect(serializedMessages).toContain('No local Cajun matches');
    expect(serializedMessages).not.toContain('Options suppressed');
  });

  it('preserves the full travel action set when AJKit visual emphasis is active', async () => {
    const loadGenerationProfile = vi.fn(async (options: LoadGenerationProfileOptions) => createProfileResponse(options));
    const resolveExperienceDirective = vi.fn(async (options: ResolveExperienceDirectiveOptions) => createExperienceDirectiveResponse(options));
    const generateTravelIntent = vi.fn(async (): Promise<TravelUiIntent> => ({
      ...exampleTravelProfileIntent,
      primaryActions: [{ id: 'save-itinerary', label: 'Save itinerary' }],
    }));
    const server = await listen({ loadGenerationProfile, resolveExperienceDirective, generateTravelIntent });
    cleanup.push(server.close);

    const response = await fetch(`${server.url}/api/generate-ui`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        experiment: 'travel',
        prompt: 'Plan a 3-day weekend trip to Warsaw for two people.',
        ajkitMcpEnabled: true,
      }),
    });
    const payload = (await response.json()) as {
      intent: { primaryActions: Array<{ id: string; label: string }> };
      profileValidation: { intent: { status: string }; messages: { status: string } };
      profileMetadata: { transport: string };
      experienceDirectiveMetadata: { transport: string };
      authorityPacket: {
        profileId: string;
        surface: string;
        transport: string;
        approvedActions: string[];
        validation: { status: string };
        directive: { provider: string; fallback: boolean; attempts: number };
      };
      latencyTarget: { targetMs: number; status: string; actualMs: number };
      metrics: { stages: Record<string, number> };
      warnings: string[];
      a2uiMessages: Array<Record<string, unknown>>;
    };

    expect(response.status).toBe(200);
    expect(payload.intent.primaryActions).toEqual([
      { id: 'save-itinerary', label: 'Save itinerary' },
      { id: 'refine-budget', label: 'Refine budget' },
      { id: 'swap-activity', label: 'Swap activity' },
    ]);
    expect(JSON.stringify(payload.a2uiMessages)).toContain('travel-action-refine-budget');
    expect(JSON.stringify(payload.a2uiMessages)).toContain('travel-action-swap-activity');
    expect(payload.profileValidation.intent.status).toBe('pass');
    expect(payload.profileValidation.messages.status).toBe('pass');
    expect(payload.profileMetadata.transport).toBe('loopback-http');
    expect(payload.experienceDirectiveMetadata.transport).toBe('loopback-http');
    expect(payload.authorityPacket).toMatchObject({
      profileId: 'travel.a2ui-generation-profile.v0_1',
      surface: 'travel',
      transport: 'loopback-http',
      approvedActions: ['save-itinerary', 'refine-budget', 'swap-activity'],
      validation: { status: 'pass' },
      directive: {
        provider: 'test',
        fallback: false,
        attempts: 1,
      },
    });
    expect(payload.latencyTarget).toMatchObject({
      targetMs: 15000,
      status: 'pass',
    });
    expect(payload.metrics.stages).toMatchObject({
      ajkitProfileMs: expect.any(Number),
      intentMs: expect.any(Number),
      experienceDirectiveMs: expect.any(Number),
      compileMessagesMs: expect.any(Number),
      profileValidationMs: expect.any(Number),
    });
    expect(payload.warnings).toEqual([]);
  });

  it('surfaces explicit Travel directive fallback warnings and authority metadata', async () => {
    const loadGenerationProfile = vi.fn(async (options: LoadGenerationProfileOptions) => createProfileResponse(options));
    const resolveExperienceDirective = vi.fn(async (options: ResolveExperienceDirectiveOptions) => {
      const response = createExperienceDirectiveResponse(options);
      const directive = JSON.parse(JSON.stringify(response.directive)) as A2uiExperienceDirective;
      directive.provenance.model_provider = 'fallback';
      directive.provenance.model = 'validated-neutral-fallback';
      directive.provenance.fallback_reason = 'LM Studio directive JSON repair failed after 2 attempts';
      const authorityPacket = directive.provenance.authority_packet as Record<string, unknown>;
      directive.provenance.authority_packet = {
        ...authorityPacket,
        transport: 'validated-neutral-fallback',
        directive: {
          ...(authorityPacket.directive as Record<string, unknown>),
          provider: 'fallback',
          model: 'validated-neutral-fallback',
          fallback: true,
          fallbackReason: 'LM Studio directive JSON repair failed after 2 attempts',
          attempts: 2,
        },
      };

      return {
        ...response,
        directive,
        metadata: {
          ...response.metadata,
          transport: 'validated-neutral-fallback' as const,
          fallbackReason: 'LM Studio directive JSON repair failed after 2 attempts',
        },
      };
    });
    const server = await listen({ loadGenerationProfile, resolveExperienceDirective });
    cleanup.push(server.close);

    const response = await fetch(`${server.url}/api/generate-ui`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        experiment: 'travel',
        prompt: 'Plan a 3-day weekend trip to Portland for two people.',
        ajkitMcpEnabled: true,
      }),
    });
    const payload = (await response.json()) as {
      experienceDirectiveMetadata: { transport: string; fallbackReason?: string };
      authorityPacket: { transport: string; directive: { provider: string; fallback: boolean; attempts: number } };
      warnings: string[];
    };

    expect(response.status).toBe(200);
    expect(payload.experienceDirectiveMetadata.transport).toBe('validated-neutral-fallback');
    expect(payload.authorityPacket).toMatchObject({
      transport: 'validated-neutral-fallback',
      directive: {
        provider: 'fallback',
        fallback: true,
        attempts: 2,
      },
    });
    expect(payload.warnings.some((warning) => warning.startsWith('directive-fallback:'))).toBe(true);
    expect(payload.warnings.join(' ')).toContain('LM Studio directive JSON repair failed after 2 attempts');
  });

  it('marks Travel latency target warnings from controlled timings', async () => {
    const previousTarget = process.env.A2UI_TRAVEL_LATENCY_TARGET_MS;
    process.env.A2UI_TRAVEL_LATENCY_TARGET_MS = '1';
    const loadGenerationProfile = vi.fn(async (options: LoadGenerationProfileOptions) => createProfileResponse(options));
    const resolveExperienceDirective = vi.fn(async (options: ResolveExperienceDirectiveOptions) => createExperienceDirectiveResponse(options));
    const generateTravelIntent = vi.fn(async (): Promise<TravelUiIntent> => {
      await new Promise((resolve) => setTimeout(resolve, 5));
      return exampleTravelProfileIntent;
    });
    const server = await listen({ loadGenerationProfile, resolveExperienceDirective, generateTravelIntent });
    cleanup.push(server.close);

    try {
      const response = await fetch(`${server.url}/api/generate-ui`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          experiment: 'travel',
          prompt: 'Plan a 3-day weekend trip to Portland for two people.',
          ajkitMcpEnabled: true,
        }),
      });
      const payload = (await response.json()) as {
        latencyTarget: { targetMs: number; status: string; actualMs: number };
        warnings: string[];
      };

      expect(response.status).toBe(200);
      expect(payload.latencyTarget.targetMs).toBe(1);
      expect(payload.latencyTarget.status).toBe('warn');
      expect(payload.latencyTarget.actualMs).toBeGreaterThan(1);
      expect(payload.warnings.some((warning) => warning.startsWith('latency-warning:'))).toBe(true);
    } finally {
      if (previousTarget === undefined) {
        delete process.env.A2UI_TRAVEL_LATENCY_TARGET_MS;
      } else {
        process.env.A2UI_TRAVEL_LATENCY_TARGET_MS = previousTarget;
      }
    }
  });

  it('keeps risk-heavy event ops restrained instead of forcing urgent red', async () => {
    const loadGenerationProfile = vi.fn(async (options: LoadGenerationProfileOptions) => createProfileResponse(options));
    const resolveVisualDirective = vi.fn(async (options: ResolveVisualDirectiveOptions) => createDirectiveResponse(options));
    const generateEventOpsIntent = vi.fn(async () => exampleEventOpsProfileIntent);
    const server = await listen({ loadGenerationProfile, resolveVisualDirective, generateEventOpsIntent });
    cleanup.push(server.close);

    const response = await fetch(`${server.url}/api/generate-ui`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        experiment: 'event-ops',
        prompt: 'Coordinate a high-risk event ops runbook for Saturday.',
        ajkitMcpEnabled: true,
      }),
    });
    const payload = (await response.json()) as {
      experiment: string;
      profileValidation: { intent: { status: string }; messages: { status: string } };
      profileSurface: string;
      visualSignals: Array<{ type: string; value: string }>;
      visualDirective: A2uiVisualDirective;
      a2uiMessages: Array<Record<string, unknown>>;
    };

    expect(response.status).toBe(200);
    expect(payload.experiment).toBe('event-ops');
    expect(payload.profileSurface).toBe('event-ops');
    expect(loadGenerationProfile).toHaveBeenCalledWith({
      surface: 'event-ops',
      source: 'live',
      featureIntent: 'Coordinate a high-risk event ops runbook for Saturday.',
    });
    expect(generateEventOpsIntent).toHaveBeenCalledWith(
      'Coordinate a high-risk event ops runbook for Saturday.',
      expect.objectContaining({
        generationProfile: expect.objectContaining({ profile_id: 'event-ops.a2ui-generation-profile.v0_1' }),
        llmProvider: 'lmstudio',
        lmStudioModel: 'test-model',
      }),
    );
    expect(resolveVisualDirective).toHaveBeenCalledWith(expect.objectContaining({
      surface: 'event-ops',
      source: 'live',
      profileId: 'event-ops.a2ui-generation-profile.v0_1',
      featureIntent: 'Coordinate a high-risk event ops runbook for Saturday.',
      intent: expect.objectContaining({ title: exampleEventOpsProfileIntent.title }),
      allowedActions: ['assign-shift', 'adjust-runbook', 'flag-event-risk'],
      visualSignals: expect.arrayContaining([
        expect.objectContaining({ type: 'environment' }),
      ]),
    }));
    expect(payload.profileValidation.intent.status).toBe('pass');
    expect(payload.profileValidation.messages.status).toBe('pass');
    expect(payload.visualSignals.some((signal) => signal.type === 'urgency')).toBe(false);
    expect(payload.visualDirective.visual_profile_id).toBe('neutral.default.v1');
    expect(payload.a2uiMessages).toHaveLength(4);
  });

  it('repairs AJKit-enabled restaurant schema failures before returning messages', async () => {
    const loadGenerationProfile = vi.fn(async (options: LoadGenerationProfileOptions) => createProfileResponse(options));
    const generateRestaurantIntent = vi.fn(async (prompt: string) => {
      if (prompt.includes('Repair the existing restaurant UI intent')) {
        return {
          ...exampleRestaurantProfileIntent,
          title: 'Reservation confirmation ready',
        };
      }

      return parseRestaurantUiIntent({
        ...exampleRestaurantProfileIntent,
        primaryActions: [{ id: 'view-reservation', label: 'View reservation' }],
      });
    });
    const server = await listen({ loadGenerationProfile, generateRestaurantIntent });
    cleanup.push(server.close);

    const response = await fetch(`${server.url}/api/generate-ui`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        experiment: 'restaurant',
        prompt: 'Continue the existing Restaurant UI after confirm-reservation.',
        ajkitMcpEnabled: true,
      }),
    });
    const payload = (await response.json()) as {
      intent: { title: string };
      profileRepair: { attempted: boolean; status: string; issueCount: number };
      profileValidation: { intent: { status: string }; messages: { status: string } };
      a2uiMessages: Array<Record<string, unknown>>;
    };

    expect(response.status).toBe(200);
    expect(generateRestaurantIntent).toHaveBeenCalledTimes(2);
    expect(generateRestaurantIntent.mock.calls[1]?.[0]).toContain('Allowed action IDs: confirm-reservation, refine-search.');
    expect(generateRestaurantIntent.mock.calls[1]?.[0]).toContain('Previous invalid intent JSON:');
    expect(payload.intent.title).toBe('Reservation confirmation ready');
    expect(payload.profileRepair).toMatchObject({ attempted: true, status: 'passed' });
    expect(payload.profileRepair.issueCount).toBeGreaterThan(0);
    expect(payload.profileValidation.intent.status).toBe('pass');
    expect(payload.profileValidation.messages.status).toBe('pass');
    expect(payload.a2uiMessages[0]?.createSurface).toMatchObject({
      theme: {
        primaryColor: '#111111',
        agentDisplayName: 'AJKit',
      },
    });
  });

  it('retries AJKit profile repair once when the repair intent fails schema validation', async () => {
    const loadGenerationProfile = vi.fn(async (options: LoadGenerationProfileOptions) => createProfileResponse(options));
    const generateRestaurantIntent = vi.fn(async (prompt: string) => {
      if (prompt.includes('final schema repair attempt')) {
        return {
          ...exampleRestaurantProfileIntent,
          title: 'Reservation confirmation ready',
        };
      }

      if (prompt.includes('Repair the existing restaurant UI intent')) {
        return parseRestaurantUiIntent({ title: 'Incomplete repair' });
      }

      return parseRestaurantUiIntent({
        ...exampleRestaurantProfileIntent,
        primaryActions: [{ id: 'view-reservation', label: 'View reservation' }],
      });
    });
    const server = await listen({ loadGenerationProfile, generateRestaurantIntent });
    cleanup.push(server.close);

    const response = await fetch(`${server.url}/api/generate-ui`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        experiment: 'restaurant',
        prompt: 'Continue the existing Restaurant UI after confirm-reservation.',
        ajkitMcpEnabled: true,
      }),
    });
    const payload = (await response.json()) as {
      intent: { title: string };
      profileRepair: { attempted: boolean; status: string; issueCount: number };
      profileValidation: { intent: { status: string }; messages: { status: string } };
      metrics: { stages: Record<string, number> };
    };

    expect(response.status).toBe(200);
    expect(generateRestaurantIntent).toHaveBeenCalledTimes(3);
    expect(generateRestaurantIntent.mock.calls[1]?.[0]).toContain('Repair the existing restaurant UI intent');
    expect(generateRestaurantIntent.mock.calls[2]?.[0]).toContain('previous AJKit profile repair attempt returned schema-invalid JSON');
    expect(generateRestaurantIntent.mock.calls[2]?.[0]).toContain('Previous repair schema errors:');
    expect(payload.intent.title).toBe('Reservation confirmation ready');
    expect(payload.profileRepair).toMatchObject({ attempted: true, status: 'passed' });
    expect(payload.profileValidation.intent.status).toBe('pass');
    expect(payload.profileValidation.messages.status).toBe('pass');
    expect(payload.metrics.stages.repairSchemaRetryIntentMs).toBeGreaterThanOrEqual(0);
  });

  it('returns 422 when AJKit profile repair still fails', async () => {
    const loadGenerationProfile = vi.fn(async (options: LoadGenerationProfileOptions) => createProfileResponse(options));
    const invalidRestaurantIntent = {
      ...exampleRestaurantProfileIntent,
      primaryActions: [{ id: 'view-reservation', label: 'View reservation' }],
    } as unknown as RestaurantUiIntent;
    const generateRestaurantIntent = vi.fn(async () => invalidRestaurantIntent);
    const server = await listen({ loadGenerationProfile, generateRestaurantIntent });
    cleanup.push(server.close);

    const response = await fetch(`${server.url}/api/generate-ui`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        experiment: 'restaurant',
        prompt: 'Continue the existing Restaurant UI after confirm-reservation.',
        ajkitMcpEnabled: true,
      }),
    });
    const payload = (await response.json()) as {
      error: string;
      profileRepair: { attempted: boolean; status: string; issueCount: number };
      details: { profileValidation: { intent: { status: string } } };
      a2uiMessages?: Array<Record<string, unknown>>;
    };

    expect(response.status).toBe(422);
    expect(payload.error).toBe('AJKit profile repair failed profile validation.');
    expect(payload.profileRepair).toMatchObject({ attempted: true, status: 'failed' });
    expect(payload.profileRepair.issueCount).toBeGreaterThan(0);
    expect(payload.details.profileValidation.intent.status).toBe('fail');
    expect(payload.a2uiMessages).toBeUndefined();
    expect(generateRestaurantIntent).toHaveBeenCalledTimes(2);
  });

  it('fails visibly when AJKit is enabled and the live profile cannot be loaded', async () => {
    const loadGenerationProfile = vi.fn(async () => {
      throw new Error('AJKit unavailable');
    });
    const generateIssueTriageIntent = vi.fn(async () => exampleIssueTriageProfileIntent);
    const server = await listen({ loadGenerationProfile, generateIssueTriageIntent });
    cleanup.push(server.close);

    const response = await fetch(`${server.url}/api/generate-ui`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        experiment: 'issue-triage',
        prompt: 'Triage the highest-risk payments bugs before release cut.',
        ajkitMcpEnabled: true,
      }),
    });
    const payload = (await response.json()) as { error: string };

    expect(response.status).toBe(502);
    expect(payload.error).toContain('AJKit unavailable');
    expect(loadGenerationProfile).toHaveBeenCalledTimes(1);
    expect(generateIssueTriageIntent).not.toHaveBeenCalled();
  });
});

function profileValidationPassed(validation: { intent: { status: string }; messages: { status: string } }) {
  return validation.intent.status === 'pass' && validation.messages.status === 'pass';
}

function createProfileResponse({ surface, source = 'fixture', featureIntent }: LoadGenerationProfileOptions) {
  const sourceProfile =
    surface === 'restaurant'
      ? restaurantProfileFixture
      : surface === 'travel'
        ? travelProfileFixture
      : surface === 'event-ops'
        ? eventOpsProfileFixture
        : issueTriageProfileFixture;
  const profile = {
    ...sourceProfile,
    feature_intent: featureIntent ?? sourceProfile.feature_intent,
  } as A2uiGenerationProfile;

  return {
    surface,
    source,
    profile,
    metadata: {
      fetchedAt: '2026-04-23T00:00:00.000Z',
      profileId: profile.profile_id,
      featureIntent: profile.feature_intent,
      transport: 'loopback-http' as const,
      endpoint: 'http://127.0.0.1:8765/mcp',
      ajkitPath: '/Users/mike/AgenticJudgmentKit',
    },
  };
}

function createDirectiveResponse({
  surface,
  profileId,
  visualSignals,
}: ResolveVisualDirectiveOptions): VisualDirectiveApiResponse {
  const urgent = visualSignals.some(
    (signal) =>
      signal.type === 'urgency' &&
      /\b(emergency|live incident|active incident|incident response|outage|blocker|time-critical)\b/i.test(signal.value),
  );
  const visualProfileId = urgent ? 'state.urgent.v1' : 'neutral.default.v1';
  const tokens = urgent
    ? {
        accentPrimary: '#B91C1C',
        accentSecondary: '#A16207',
        surface: '#FFFBFA',
        surfaceMuted: '#FEE2E2',
        text: '#18181B',
        border: '#FCA5A5',
        focusRing: '#DC2626',
      }
    : {
        accentPrimary: '#111111',
        accentSecondary: '#71717A',
        surface: '#FFFFFF',
        surfaceMuted: '#F4F4F5',
        text: '#18181B',
        border: '#D4D4D8',
        focusRing: '#18181B',
      };

  const directive: A2uiVisualDirective = {
    version: '1.0.0',
    kind: 'a2ui_visual_directive',
    directive_id: `${profileId}.${visualProfileId}`,
    visual_profile_id: visualProfileId,
    tokens,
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
      generation_profile_id: profileId,
    },
    rationale: urgent ? ['Urgency signal selected urgent profile.'] : ['Default neutral visual profile.'],
  };

  return {
    surface,
    source: 'live',
    directive,
    metadata: {
      fetchedAt: '2026-04-23T00:00:00.000Z',
      directiveId: directive.directive_id,
      visualProfileId,
      transport: 'loopback-http',
      endpoint: 'http://127.0.0.1:8765/mcp',
      ajkitPath: '/Users/mike/AgenticJudgmentKit',
    },
  };
}

function createExperienceDirectiveResponse(
  options: ResolveExperienceDirectiveOptions,
): ExperienceDirectiveApiResponse {
  const visualResponse = createDirectiveResponse(options);
  const directive: A2uiExperienceDirective = {
    version: '1.0.0',
    kind: 'a2ui_experience_directive',
    directive_id: `${options.profileId}.experience.${visualResponse.directive.visual_profile_id}`,
    visual: {
      visual_profile_id: visualResponse.directive.visual_profile_id,
      tokens: visualResponse.directive.tokens,
      component_recipes: visualResponse.directive.component_recipes,
      semantic_hints: {
        imagery: ['contextual evidence'],
        iconography: ['list-check'],
      },
    },
    layout: {
      density: options.surface === 'issue-triage' || options.surface === 'event-ops' ? 'compact' : 'comfortable',
      grouping: 'context-aware proof grouping',
      priority_sections: ['context', 'criteria', 'items'],
      repeated_entity_presentation: options.surface === 'restaurant' ? 'cards' : 'tabs',
    },
    content: {
      tone: 'focused, practical, context-aware',
      framing: 'Frame the surface around user intent and safe next actions.',
      section_labels: {
        context: 'Context',
        criteria: 'Decision criteria',
        items: 'Options',
      },
      empty_state: 'Generate an adaptive A2UI surface.',
      loading_state: 'Resolving context-aware surface direction.',
      error_state: 'The surface could not be adapted.',
    },
    interaction: {
      primary_action_emphasis: 'first-approved-action',
      secondary_action_treatment: 'outline-neutral',
      continuation_focus: 'Refresh the surface around the user action.',
      no_side_effects_reminder: 'Generated actions describe UI state only.',
    },
    constraints: {
      approved_components: options.allowedComponents ?? ['Column', 'Row', 'Card', 'Text', 'TextField', 'Button', 'Tabs'],
      approved_actions: options.allowedActions ?? [],
      contrast: 'wcag-aa',
      maxAccentColors: 2,
      noRawCss: true,
      noClassNames: true,
    },
    provenance: {
      resolver_tool: 'resolve_a2ui_experience_directive',
      generation_profile_id: options.profileId,
      model_provider: 'test',
      model: 'test-directive-model',
      authority_packet: {
        version: '1.0.0',
        kind: 'a2ui_authority_packet',
        source: 'ajkit-mcp',
        profileId: options.profileId,
        surface: options.surface,
        resolverTool: 'resolve_a2ui_experience_directive',
        transport: 'loopback-http',
        approvedComponents: options.allowedComponents ?? ['Column', 'Row', 'Card', 'Text', 'TextField', 'Button', 'Tabs'],
        approvedActions: options.allowedActions ?? [],
        validation: {
          status: 'pass',
          checks: ['safe-directive-syntax', 'contrast', 'approved-components', 'approved-actions'],
        },
        directive: {
          provider: 'test',
          model: 'test-directive-model',
          fallback: false,
          attempts: 1,
        },
      },
    },
    rationale: [`Resolved ${visualResponse.directive.visual_profile_id}.`],
  };

  return {
    surface: options.surface,
    source: 'live',
    directive,
    metadata: {
      fetchedAt: '2026-04-23T00:00:00.000Z',
      directiveId: directive.directive_id,
      visualProfileId: directive.visual.visual_profile_id,
      transport: 'loopback-http',
      endpoint: 'http://127.0.0.1:8765/mcp',
      ajkitPath: '/Users/mike/AgenticJudgmentKit',
    },
  };
}
