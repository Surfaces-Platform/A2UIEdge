import { afterAll, describe, expect, it } from 'vitest';
import type { AddressInfo } from 'node:net';
import { createApp } from '../server/index';
import candidateReviewProfileFixture from '../shared/a2ui-generation-profiles/candidate-review/profile.fixture.json';
import eventOpsProfileFixture from '../shared/a2ui-generation-profiles/event-ops/profile.fixture.json';
import homeProjectProfileFixture from '../shared/a2ui-generation-profiles/home-project/profile.fixture.json';
import issueTriageProfileFixture from '../shared/a2ui-generation-profiles/issue-triage/profile.fixture.json';
import lessonPlanProfileFixture from '../shared/a2ui-generation-profiles/lesson-plan/profile.fixture.json';
import restaurantProfileFixture from '../shared/a2ui-generation-profiles/restaurant/profile.fixture.json';
import travelProfileFixture from '../shared/a2ui-generation-profiles/travel/profile.fixture.json';
import type { A2uiGenerationProfile } from '../shared/a2ui-generation-profiles/core/types';

async function listen() {
  const app = createApp({
    assertLlmProviderReady: async () => {},
    generateRestaurantIntent: async () => {
      throw new Error('not used');
    },
    generateTravelIntent: async () => {
      throw new Error('not used');
    },
    generateCandidateReviewIntent: async () => {
      throw new Error('not used');
    },
    generateIssueTriageIntent: async () => {
      throw new Error('not used');
    },
    generateEventOpsIntent: async () => {
      throw new Error('not used');
    },
    generateLessonPlanIntent: async () => {
      throw new Error('not used');
    },
    generateHomeProjectIntent: async () => {
      throw new Error('not used');
    },
    loadGenerationProfile: async ({ surface, source = 'fixture', featureIntent }) => {
      const profile = (
        surface === 'travel'
          ? {
              ...travelProfileFixture,
              feature_intent: featureIntent ?? travelProfileFixture.feature_intent,
            }
          : surface === 'candidate-review'
            ? {
                ...candidateReviewProfileFixture,
                feature_intent: featureIntent ?? candidateReviewProfileFixture.feature_intent,
              }
          : surface === 'issue-triage'
            ? {
                ...issueTriageProfileFixture,
                feature_intent: featureIntent ?? issueTriageProfileFixture.feature_intent,
              }
          : surface === 'event-ops'
            ? {
                ...eventOpsProfileFixture,
                feature_intent: featureIntent ?? eventOpsProfileFixture.feature_intent,
              }
          : surface === 'lesson-plan'
            ? {
                ...lessonPlanProfileFixture,
                feature_intent: featureIntent ?? lessonPlanProfileFixture.feature_intent,
              }
          : surface === 'home-project'
            ? {
                ...homeProjectProfileFixture,
                feature_intent: featureIntent ?? homeProjectProfileFixture.feature_intent,
              }
          : {
              ...restaurantProfileFixture,
              feature_intent: featureIntent ?? restaurantProfileFixture.feature_intent,
            }
      ) as A2uiGenerationProfile;

      return {
        surface,
        source,
        profile,
        metadata: {
          fetchedAt: '2026-04-23T00:00:00.000Z',
          profileId: profile.profile_id,
          featureIntent: profile.feature_intent,
          transport: source === 'live' ? 'loopback-http' : 'fixture',
          endpoint: source === 'live' ? 'http://127.0.0.1:8765/mcp' : undefined,
          ajkitPath: source === 'live' ? '/Users/mike/AgenticJudgmentKit' : undefined,
        },
      };
    },
    resolveVisualDirective: async () => {
      throw new Error('not used');
    },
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

describe('generation profile dev API', () => {
  const cleanup: Array<() => Promise<void>> = [];

  afterAll(async () => {
    for (const close of cleanup.reverse()) {
      await close();
    }
  });

  it('returns fixture profiles by default', async () => {
    const server = await listen();
    cleanup.push(server.close);

    const response = await fetch(`${server.url}/api/dev/generation-profile`);
    const payload = (await response.json()) as {
      surface: string;
      source: string;
      profile: { surface_domain: string; profile_id: string };
    };

    expect(response.status).toBe(200);
    expect(payload.surface).toBe('restaurant');
    expect(payload.source).toBe('fixture');
    expect(payload.profile.surface_domain).toBe('restaurant');
    expect(payload.profile.profile_id).toBe(restaurantProfileFixture.profile_id);
  });

  it('returns live travel profiles and forwards feature intent', async () => {
    const server = await listen();
    cleanup.push(server.close);

    const response = await fetch(
      `${server.url}/api/dev/generation-profile?surface=travel&source=live&featureIntent=${encodeURIComponent(
        'Generate a trip surface',
      )}`,
    );
    const payload = (await response.json()) as {
      surface: string;
      source: string;
      profile: { surface_domain: string; feature_intent: string };
      metadata: { ajkitPath?: string; transport: string; endpoint?: string };
    };

    expect(response.status).toBe(200);
    expect(payload.surface).toBe('travel');
    expect(payload.source).toBe('live');
    expect(payload.profile.surface_domain).toBe('travel');
    expect(payload.profile.feature_intent).toBe('Generate a trip surface');
    expect(payload.metadata.ajkitPath).toBe('/Users/mike/AgenticJudgmentKit');
    expect(payload.metadata.transport).toBe('loopback-http');
    expect(payload.metadata.endpoint).toBe('http://127.0.0.1:8765/mcp');
  });

  it('returns candidate-review fixture profiles', async () => {
    const server = await listen();
    cleanup.push(server.close);

    const response = await fetch(`${server.url}/api/dev/generation-profile?surface=candidate-review`);
    const payload = (await response.json()) as {
      surface: string;
      source: string;
      profile: { surface_domain: string; profile_id: string };
    };

    expect(response.status).toBe(200);
    expect(payload.surface).toBe('candidate-review');
    expect(payload.source).toBe('fixture');
    expect(payload.profile.surface_domain).toBe('candidate-review');
    expect(payload.profile.profile_id).toBe(candidateReviewProfileFixture.profile_id);
  });

  it('returns issue-triage fixture profiles', async () => {
    const server = await listen();
    cleanup.push(server.close);

    const response = await fetch(`${server.url}/api/dev/generation-profile?surface=issue-triage`);
    const payload = (await response.json()) as {
      surface: string;
      source: string;
      profile: { surface_domain: string; profile_id: string };
    };

    expect(response.status).toBe(200);
    expect(payload.surface).toBe('issue-triage');
    expect(payload.source).toBe('fixture');
    expect(payload.profile.surface_domain).toBe('issue-triage');
    expect(payload.profile.profile_id).toBe(issueTriageProfileFixture.profile_id);
  });

  it('returns fixture profiles for the three workflow proof surfaces', async () => {
    const server = await listen();
    cleanup.push(server.close);

    for (const [surface, fixture] of [
      ['event-ops', eventOpsProfileFixture],
      ['lesson-plan', lessonPlanProfileFixture],
      ['home-project', homeProjectProfileFixture],
    ] as const) {
      const response = await fetch(`${server.url}/api/dev/generation-profile?surface=${surface}`);
      const payload = (await response.json()) as {
        surface: string;
        source: string;
        profile: { surface_domain: string; profile_id: string };
      };

      expect(response.status).toBe(200);
      expect(payload.surface).toBe(surface);
      expect(payload.source).toBe('fixture');
      expect(payload.profile.surface_domain).toBe(surface);
      expect(payload.profile.profile_id).toBe(fixture.profile_id);
    }
  });

  it('rejects invalid surface and source query values', async () => {
    const server = await listen();
    cleanup.push(server.close);

    const invalidSurface = await fetch(`${server.url}/api/dev/generation-profile?surface=calendar`);
    const invalidSource = await fetch(`${server.url}/api/dev/generation-profile?source=cache`);

    expect(invalidSurface.status).toBe(400);
    expect(await invalidSurface.json()).toEqual({
      error:
        'Query param surface must be one of "restaurant", "travel", "candidate-review", "issue-triage", "event-ops", "lesson-plan", "home-project".',
    });
    expect(invalidSource.status).toBe(400);
    expect(await invalidSource.json()).toEqual({
      error: 'Query param source must be either "fixture" or "live".',
    });
  });

  it('surfaces live fetch failures without falling back', async () => {
    const app = createApp({
      assertLlmProviderReady: async () => {},
      generateRestaurantIntent: async () => {
        throw new Error('not used');
      },
      generateTravelIntent: async () => {
        throw new Error('not used');
      },
      generateCandidateReviewIntent: async () => {
        throw new Error('not used');
      },
      generateIssueTriageIntent: async () => {
        throw new Error('not used');
      },
      generateEventOpsIntent: async () => {
        throw new Error('not used');
      },
      generateLessonPlanIntent: async () => {
        throw new Error('not used');
      },
      generateHomeProjectIntent: async () => {
        throw new Error('not used');
      },
      loadGenerationProfile: async () => {
        throw new Error('AJKit MCP unavailable');
      },
      resolveVisualDirective: async () => {
        throw new Error('not used');
      },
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
    const server = await new Promise<{ close: () => Promise<void>; url: string }>((resolve, reject) => {
      const httpServer = app.listen(0, '127.0.0.1', () => {
        const address = httpServer.address();
        if (!address || typeof address === 'string') {
          reject(new Error('Server did not expose a TCP address.'));
          return;
        }

        resolve({
          url: `http://127.0.0.1:${(address as AddressInfo).port}`,
          close: () =>
            new Promise<void>((closeResolve, closeReject) => {
              httpServer.close((error) => (error ? closeReject(error) : closeResolve()));
            }),
        });
      });
    });
    cleanup.push(server.close);

    const response = await fetch(`${server.url}/api/dev/generation-profile?surface=travel&source=live`);
    const payload = (await response.json()) as { error: string };

    expect(response.status).toBe(502);
    expect(payload.error).toBe('AJKit MCP unavailable');
  });
});
