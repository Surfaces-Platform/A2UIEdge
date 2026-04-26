import { describe, expect, it } from 'vitest';
import {
  evaluateTravelProofResponse,
  travelProofActionLabels,
  travelProofApprovedActions,
  travelProofLatencyTargetMs,
  type TravelProofPayload,
} from '../scripts/travel-proof-assertions';

function createPassingPayload(overrides: Partial<TravelProofPayload> = {}): TravelProofPayload {
  return {
    experiment: 'travel',
    ajkitMcpEnabled: true,
    intent: {
      primaryActions: travelProofApprovedActions.map((id, index) => ({
        id,
        label: travelProofActionLabels[index],
      })),
    },
    a2uiMessages: travelProofApprovedActions.map((id) => ({
      id: `travel-action-${id}`,
      component: 'Button',
    })),
    profileValidation: {
      intent: { status: 'pass' },
      messages: { status: 'pass' },
    },
    profileMetadata: {
      transport: 'loopback-http',
    },
    experienceDirective: {
      kind: 'a2ui_experience_directive',
      provenance: {
        model_provider: 'lm-studio',
      },
    },
    experienceDirectiveMetadata: {
      transport: 'loopback-http',
    },
    authorityPacket: {
      kind: 'a2ui_authority_packet',
      profileId: 'travel.a2ui-generation-profile.v0_1',
      surface: 'travel',
      transport: 'loopback-http',
      approvedActions: [...travelProofApprovedActions],
      approvedComponents: ['Text', 'Button', 'Card', 'Tabs'],
      validation: {
        status: 'pass',
        checks: ['profile', 'messages'],
      },
      directive: {
        provider: 'lm-studio',
        model: 'google/gemma-4-e2b',
        fallback: false,
        attempts: 1,
      },
    },
    latencyTarget: {
      targetMs: travelProofLatencyTargetMs,
      status: 'pass',
      actualMs: 1200,
    },
    metrics: {
      latencyMs: 1200,
      stages: {
        ajkitProfileMs: 1,
        intentMs: 1,
        experienceDirectiveMs: 1,
        compileMessagesMs: 1,
        profileValidationMs: 1,
      },
    },
    warnings: [],
    ...overrides,
  };
}

describe('Travel proof assertions', () => {
  it('passes the governed warm Travel proof path', () => {
    const result = evaluateTravelProofResponse(createPassingPayload(), {
      surfaceText: [
        'Portland weekend',
        'No real booking is created in this model-only itinerary.',
        ...travelProofActionLabels,
      ].join('\n'),
      directiveMode: 'model-directed',
    });

    expect(result.passed).toBe(true);
    expect(result.failureReasons).toEqual([]);
  });

  it('fails when the directive falls back quietly', () => {
    const authorityPacket = createPassingPayload().authorityPacket!;
    const result = evaluateTravelProofResponse(
      createPassingPayload({
        experienceDirective: {
          kind: 'a2ui_experience_directive',
          provenance: {
            model_provider: 'fallback',
          },
        },
        experienceDirectiveMetadata: {
          transport: 'validated-neutral-fallback',
          fallbackReason: 'LM Studio directive JSON repair failed after 2 attempts',
        },
        authorityPacket: {
          ...authorityPacket,
          transport: 'validated-neutral-fallback',
          directive: {
            provider: 'fallback',
            model: 'validated-neutral-fallback',
            fallback: true,
            fallbackReason: 'LM Studio directive JSON repair failed after 2 attempts',
            attempts: 2,
          },
        },
        warnings: [
          'directive-fallback: AJKit directive fell back to a validated neutral profile: LM Studio directive JSON repair failed after 2 attempts',
        ],
      }),
      {
        surfaceText: ['Portland weekend', 'No real booking is created.', ...travelProofActionLabels].join('\n'),
        directiveMode: 'fallback',
      },
    );

    expect(result.passed).toBe(false);
    expect(result.checks.filter((check) => check.status === 'fail').map((check) => check.id)).toEqual(
      expect.arrayContaining([
        'loopback-directive-transport',
        'authority-packet',
        'model-directed-directive',
        'no-directive-fallback-warning',
      ]),
    );
  });

  it('fails on leaked IDs, missing approved actions, and latency warnings', () => {
    const result = evaluateTravelProofResponse(
      createPassingPayload({
        intent: {
          primaryActions: [{ id: 'save-itinerary', label: 'Save itinerary' }],
        },
        a2uiMessages: [{ id: 'travel-action-save-itinerary' }],
        latencyTarget: {
          targetMs: travelProofLatencyTargetMs,
          status: 'warn',
          actualMs: 16_000,
        },
        warnings: [
          `latency-warning: Travel governed generation took 16000ms, above the ${travelProofLatencyTargetMs}ms warm target.`,
        ],
      }),
      {
        surfaceText: [
          'Portland weekend',
          'save-itinerary',
          'The hotel booking was confirmed.',
          'Save itinerary',
        ].join('\n'),
        directiveMode: 'model-directed',
      },
    );

    expect(result.passed).toBe(false);
    expect(result.checks.filter((check) => check.status === 'fail').map((check) => check.id)).toEqual(
      expect.arrayContaining([
        'approved-actions-preserved',
        'approved-actions-visible',
        'clean-user-facing-copy',
        'side-effect-copy',
        'latency-target',
      ]),
    );
  });
});
