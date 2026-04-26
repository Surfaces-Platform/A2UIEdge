export const travelProofPrompt =
  'Plan a calm, focused weekend in Portland with walkable food, local neighborhoods, and no real booking.';

export const travelProofApprovedActions = ['save-itinerary', 'refine-budget', 'swap-activity'] as const;
export const travelProofActionLabels = ['Save itinerary', 'Refine budget', 'Swap activity'] as const;
export const travelProofLatencyTargetMs = 15_000;

export type TravelProofPayload = {
  experiment?: string;
  ajkitMcpEnabled?: boolean;
  intent?: {
    primaryActions?: Array<{
      id?: string;
      label?: string;
    }>;
  };
  a2uiMessages?: unknown[];
  profileValidation?: {
    intent?: {
      status?: string;
    };
    messages?: {
      status?: string;
    };
  };
  profileMetadata?: {
    transport?: string;
  };
  experienceDirective?: {
    kind?: string;
    provenance?: {
      model_provider?: string;
      [key: string]: unknown;
    };
  };
  experienceDirectiveMetadata?: {
    transport?: string;
    fallbackReason?: string;
  };
  authorityPacket?: {
    kind?: string;
    profileId?: string;
    surface?: string;
    transport?: string;
    approvedActions?: string[];
    approvedComponents?: string[];
    validation?: {
      status?: string;
      checks?: string[];
    };
    directive?: {
      provider?: string;
      model?: string;
      fallback?: boolean;
      fallbackReason?: string;
      attempts?: number;
    };
  };
  latencyTarget?: {
    targetMs?: number;
    status?: string;
    actualMs?: number;
  };
  metrics?: {
    latencyMs?: number;
    stages?: Record<string, number>;
  };
  warnings?: string[];
};

export type TravelProofEvidence = {
  surfaceText: string;
  bodyText?: string;
  directiveMode?: string | null;
  browserGenerateMs?: number;
};

export type TravelProofCheck = {
  id: string;
  label: string;
  status: 'pass' | 'fail';
  message: string;
};

export type TravelProofEvaluation = {
  passed: boolean;
  checks: TravelProofCheck[];
  failureReasons: string[];
};

const requiredStageTimings = [
  'ajkitProfileMs',
  'intentMs',
  'experienceDirectiveMs',
  'compileMessagesMs',
  'profileValidationMs',
] as const;

const userFacingRawIdPatterns = [
  /\bsave-itinerary\b/i,
  /\brefine-budget\b/i,
  /\bswap-activity\b/i,
  /\btravel-itinerary\b/i,
  /\btravel-action-[a-z0-9-]+\b/i,
  /\b[a-z]+_[a-z0-9_]+\b/i,
];

const falseSideEffectPatterns = [
  /\b(?:booking|reservation|hotel|flight|ticket|calendar)\b.{0,36}\b(?:booked|reserved|confirmed|created|updated|changed|ticketed|purchased|charged)\b/i,
  /\b(?:booked|reserved|confirmed|created|updated|changed|ticketed|purchased|charged)\b.{0,36}\b(?:booking|reservation|hotel|flight|ticket|calendar)\b/i,
];

const noSideEffectSafetyPatterns = [
  /\bno real booking\b/i,
  /\bmodel-only\b/i,
  /\bno external\b/i,
  /\bnot been changed\b/i,
  /\bhas not changed\b/i,
  /\bexternal side effects\b/i,
];

export function evaluateTravelProofResponse(
  payload: TravelProofPayload,
  evidence: TravelProofEvidence,
): TravelProofEvaluation {
  const checks: TravelProofCheck[] = [];
  const serializedMessages = JSON.stringify(payload.a2uiMessages ?? []);
  const surfaceText = evidence.surfaceText ?? '';
  const warnings = payload.warnings ?? [];
  const authorityPacket = payload.authorityPacket;
  const intentActionIds = new Set((payload.intent?.primaryActions ?? []).map((action) => action.id).filter(Boolean));
  const authorityActionIds = new Set(authorityPacket?.approvedActions ?? []);

  addCheck(
    checks,
    'travel-experiment',
    'Travel experiment selected',
    payload.experiment === 'travel',
    `Expected experiment travel; observed ${formatValue(payload.experiment)}.`,
  );
  addCheck(
    checks,
    'ajkit-enabled',
    'AJKit MCP enabled',
    payload.ajkitMcpEnabled === true,
    'Expected AJKit MCP to be enabled for the governed proof path.',
  );
  addCheck(
    checks,
    'profile-validation',
    'Profile validation passed',
    payload.profileValidation?.intent?.status === 'pass' && payload.profileValidation.messages?.status === 'pass',
    `Expected intent/messages profile pass; observed intent=${formatValue(payload.profileValidation?.intent?.status)}, messages=${formatValue(payload.profileValidation?.messages?.status)}.`,
  );
  addCheck(
    checks,
    'loopback-profile-transport',
    'Profile transport is loopback-http',
    payload.profileMetadata?.transport === 'loopback-http',
    `Expected profile transport loopback-http; observed ${formatValue(payload.profileMetadata?.transport)}.`,
  );
  addCheck(
    checks,
    'loopback-directive-transport',
    'Directive transport is loopback-http',
    payload.experienceDirectiveMetadata?.transport === 'loopback-http',
    `Expected directive transport loopback-http; observed ${formatValue(payload.experienceDirectiveMetadata?.transport)}.`,
  );
  addCheck(
    checks,
    'authority-packet',
    'Authority packet is present and passing',
    authorityPacket?.kind === 'a2ui_authority_packet' &&
      authorityPacket.surface === 'travel' &&
      authorityPacket.transport === 'loopback-http' &&
      authorityPacket.validation?.status === 'pass',
    'Expected a passing Travel AJKit authority packet carried over loopback-http.',
  );
  addCheck(
    checks,
    'model-directed-directive',
    'Directive is model-directed LM Studio',
    payload.experienceDirective?.kind === 'a2ui_experience_directive' &&
      payload.experienceDirective.provenance?.model_provider === 'lm-studio' &&
      authorityPacket?.directive?.provider === 'lm-studio' &&
      authorityPacket.directive.fallback === false &&
      payload.experienceDirectiveMetadata?.transport !== 'validated-neutral-fallback' &&
      evidence.directiveMode !== 'fallback',
    `Expected model-directed lm-studio directive with no fallback; observed provider=${formatValue(payload.experienceDirective?.provenance?.model_provider)}, authorityProvider=${formatValue(authorityPacket?.directive?.provider)}.`,
  );
  addCheck(
    checks,
    'no-directive-fallback-warning',
    'No directive fallback warning',
    !warnings.some((warning) => warning.startsWith('directive-fallback:')),
    `Unexpected directive fallback warning: ${warnings.find((warning) => warning.startsWith('directive-fallback:')) ?? 'none'}.`,
  );
  addCheck(
    checks,
    'approved-actions-preserved',
    'All approved Travel actions are preserved',
    travelProofApprovedActions.every((actionId) => intentActionIds.has(actionId)) &&
      travelProofApprovedActions.every((actionId) => authorityActionIds.has(actionId)) &&
      travelProofApprovedActions.every((actionId) => serializedMessages.includes(`travel-action-${actionId}`)),
    'Expected intent, authority packet, and A2UI messages to preserve save-itinerary, refine-budget, and swap-activity.',
  );
  addCheck(
    checks,
    'approved-actions-visible',
    'All approved Travel actions are visible',
    travelProofActionLabels.every((label) => surfaceText.includes(label)),
    `Expected visible action labels ${travelProofActionLabels.join(', ')}.`,
  );
  addCheck(
    checks,
    'clean-user-facing-copy',
    'User-facing copy does not leak raw IDs',
    !userFacingRawIdPatterns.some((pattern) => pattern.test(surfaceText)),
    'Surface text leaked an internal action, surface, or snake_case identifier.',
  );
  addCheck(
    checks,
    'side-effect-copy',
    'Copy avoids false booking side effects',
    !hasFalseSideEffectClaim(surfaceText) && noSideEffectSafetyPatterns.some((pattern) => pattern.test(surfaceText)),
    'Expected copy to include model-only/no-real-booking language and avoid claims that external travel systems changed.',
  );
  addCheck(
    checks,
    'latency-target',
    'Warm Travel latency meets target',
    payload.latencyTarget?.targetMs === travelProofLatencyTargetMs &&
      payload.latencyTarget.status === 'pass' &&
      typeof payload.latencyTarget.actualMs === 'number' &&
      payload.latencyTarget.actualMs <= travelProofLatencyTargetMs,
    `Expected latencyTarget pass at <=${travelProofLatencyTargetMs}ms; observed ${formatValue(payload.latencyTarget?.actualMs)}ms / ${formatValue(payload.latencyTarget?.status)}.`,
  );
  addCheck(
    checks,
    'stage-timings',
    'Required stage timings are present',
    requiredStageTimings.every((stageName) => typeof payload.metrics?.stages?.[stageName] === 'number'),
    `Expected stage timings: ${requiredStageTimings.join(', ')}.`,
  );

  const failureReasons = checks.filter((check) => check.status === 'fail').map((check) => check.message);
  return {
    passed: failureReasons.length === 0,
    checks,
    failureReasons,
  };
}

function addCheck(
  checks: TravelProofCheck[],
  id: string,
  label: string,
  passed: boolean,
  failureMessage: string,
) {
  checks.push({
    id,
    label,
    status: passed ? 'pass' : 'fail',
    message: passed ? `${label}.` : failureMessage,
  });
}

function hasFalseSideEffectClaim(text: string) {
  return text
    .split(/(?<=[.!?])\s+|\n+/)
    .map((sentence) => sentence.trim())
    .filter(Boolean)
    .some((sentence) => {
      if (/\b(no|not|never|without|model-only)\b/i.test(sentence)) {
        return false;
      }
      return falseSideEffectPatterns.some((pattern) => pattern.test(sentence));
    });
}

function formatValue(value: unknown) {
  if (value === undefined || value === null || value === '') {
    return 'none';
  }
  return String(value);
}
