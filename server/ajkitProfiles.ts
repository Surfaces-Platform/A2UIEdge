import { Client } from '@modelcontextprotocol/sdk/client/index.js';
import { StdioClientTransport } from '@modelcontextprotocol/sdk/client/stdio.js';
import { StreamableHTTPClientTransport } from '@modelcontextprotocol/sdk/client/streamableHttp.js';
import restaurantProfileFixture from '../shared/a2ui-generation-profiles/restaurant/profile.fixture.json';
import candidateReviewProfileFixture from '../shared/a2ui-generation-profiles/candidate-review/profile.fixture.json';
import eventOpsProfileFixture from '../shared/a2ui-generation-profiles/event-ops/profile.fixture.json';
import homeProjectProfileFixture from '../shared/a2ui-generation-profiles/home-project/profile.fixture.json';
import issueTriageProfileFixture from '../shared/a2ui-generation-profiles/issue-triage/profile.fixture.json';
import lessonPlanProfileFixture from '../shared/a2ui-generation-profiles/lesson-plan/profile.fixture.json';
import travelProfileFixture from '../shared/a2ui-generation-profiles/travel/profile.fixture.json';
import type {
  A2uiGenerationProfile,
  GenerationProfileApiResponse,
  GenerationProfileSurface,
  ProfileTransport,
  ProfileSource,
} from '../shared/a2ui-generation-profiles/core/types';
import {
  validateA2uiExperienceDirectiveCandidate,
  validateA2uiVisualDirectiveCandidate,
  type A2uiAuthorityPacket,
  type A2uiExperienceDirective,
  type A2uiVisualDirective,
  type A2uiVisualSignal,
} from '../shared/a2uiVisualRules';

const defaultFeatureIntents: Record<GenerationProfileSurface, string> = {
  restaurant: 'Generate a restaurant booking surface with constrained A2UI output.',
  travel: 'Generate a weekend travel itinerary surface with constrained A2UI output.',
  'candidate-review': 'Generate a hiring candidate review surface with constrained A2UI output.',
  'issue-triage': 'Generate an engineering issue triage surface with constrained A2UI output.',
  'event-ops': 'Generate an event operations surface with constrained A2UI output.',
  'lesson-plan': 'Generate an adaptive lesson planning surface with constrained A2UI output.',
  'home-project': 'Generate a home project planning surface with constrained A2UI output.',
};

const profileFixtures: Record<GenerationProfileSurface, A2uiGenerationProfile> = {
  restaurant: restaurantProfileFixture as A2uiGenerationProfile,
  travel: travelProfileFixture as A2uiGenerationProfile,
  'candidate-review': candidateReviewProfileFixture as A2uiGenerationProfile,
  'issue-triage': issueTriageProfileFixture as A2uiGenerationProfile,
  'event-ops': eventOpsProfileFixture as A2uiGenerationProfile,
  'lesson-plan': lessonPlanProfileFixture as A2uiGenerationProfile,
  'home-project': homeProjectProfileFixture as A2uiGenerationProfile,
};

export type LoadGenerationProfileOptions = {
  surface: GenerationProfileSurface;
  source?: ProfileSource;
  featureIntent?: string;
};

export type ResolveVisualDirectiveOptions = {
  surface: GenerationProfileSurface;
  source?: Exclude<ProfileSource, 'fixture'>;
  profileId: string;
  featureIntent?: string;
  intent?: unknown;
  actionContext?: Record<string, unknown>;
  visualSignals: A2uiVisualSignal[];
  environment?: Record<string, unknown>;
  allowedComponents?: string[];
  allowedActions?: string[];
  llmProvider?: 'codex-cli' | 'lmstudio';
  llmModel?: string;
  llmReasoningEffort?: string;
};

export type ResolveExperienceDirectiveOptions = ResolveVisualDirectiveOptions;

type DirectiveTransport = Exclude<ProfileTransport, 'fixture'> | 'validated-neutral-fallback' | 'mocked';

type CachedProfileFetch = {
  profile: A2uiGenerationProfile;
  transport: Exclude<ProfileTransport, 'fixture'>;
  endpoint?: string;
};

type CachedExperienceDirectiveFetch = {
  directive: A2uiExperienceDirective;
  transport: DirectiveTransport;
  endpoint?: string;
};

type CachedVisualDirectiveFetch = {
  directive: A2uiVisualDirective;
  transport: Exclude<ProfileTransport, 'fixture'>;
  endpoint?: string;
};

const generationProfileCache = new Map<string, CachedProfileFetch>();
const experienceDirectiveCache = new Map<string, CachedExperienceDirectiveFetch>();
const visualDirectiveCache = new Map<string, CachedVisualDirectiveFetch>();

export type ExperienceDirectiveApiResponse = {
  surface: GenerationProfileSurface;
  source: Exclude<ProfileSource, 'fixture'>;
  directive: A2uiExperienceDirective;
  metadata: {
    fetchedAt: string;
    directiveId: string;
    visualProfileId: A2uiExperienceDirective['visual']['visual_profile_id'];
    transport: DirectiveTransport;
    endpoint?: string;
    ajkitPath?: string;
    fallbackReason?: string;
  };
};

export type VisualDirectiveApiResponse = {
  surface: GenerationProfileSurface;
  source: Exclude<ProfileSource, 'fixture'>;
  directive: A2uiVisualDirective;
  metadata: {
    fetchedAt: string;
    directiveId: string;
    visualProfileId: A2uiVisualDirective['visual_profile_id'];
    transport: DirectiveTransport;
    endpoint?: string;
    ajkitPath?: string;
  };
};

export async function loadGenerationProfile({
  surface,
  source = 'fixture',
  featureIntent,
}: LoadGenerationProfileOptions): Promise<GenerationProfileApiResponse> {
  const fetchedAt = new Date().toISOString();
  const liveFetch =
    source === 'live'
      ? await fetchAjkitGenerationProfile({ surface, featureIntent })
      : null;
  const profile = liveFetch?.profile ?? readGenerationProfileFixture(surface);
  const metadata: GenerationProfileApiResponse['metadata'] = {
    fetchedAt,
    profileId: profile.profile_id,
    featureIntent: profile.feature_intent,
    transport: liveFetch?.transport ?? 'fixture',
    endpoint: liveFetch?.endpoint,
    ajkitPath: source === 'live' ? resolveAjkitRoot() : undefined,
  };

  return {
    surface,
    source,
    profile,
    metadata,
  };
}

export async function resolveExperienceDirective({
  surface,
  source = 'live',
  profileId,
  featureIntent,
  intent,
  actionContext,
  visualSignals,
  environment,
  allowedComponents,
  allowedActions,
  llmProvider,
  llmModel,
  llmReasoningEffort,
}: ResolveExperienceDirectiveOptions): Promise<ExperienceDirectiveApiResponse> {
  const fetchedAt = new Date().toISOString();
  let liveFetch: Awaited<ReturnType<typeof fetchAjkitExperienceDirective>>;

  try {
    liveFetch = await fetchAjkitExperienceDirective({
      surface,
      profileId,
      featureIntent,
      intent,
      actionContext,
      visualSignals,
      environment,
      allowedComponents,
      allowedActions,
      llmProvider,
      llmModel,
      llmReasoningEffort,
    });
  } catch (error) {
    liveFetch = {
      directive: createLocalExperienceFallback({
        surface,
        profileId,
        featureIntent,
        intent,
        actionContext,
        visualSignals,
        allowedComponents,
        allowedActions,
        llmProvider,
        llmModel,
        llmReasoningEffort,
        fallbackReason: describeError(error),
      }),
      transport: 'validated-neutral-fallback',
      endpoint: resolveAjkitLoopbackEndpoint(),
    };
  }

  const directive = attachAuthorityPacketTransport(liveFetch.directive, liveFetch.transport, liveFetch.endpoint);

  return {
    surface,
    source,
    directive,
    metadata: {
      fetchedAt,
      directiveId: directive.directive_id,
      visualProfileId: directive.visual.visual_profile_id,
      transport: liveFetch.transport,
      endpoint: liveFetch.endpoint,
      ajkitPath: resolveAjkitRoot(),
      fallbackReason: directive.provenance.fallback_reason as string | undefined,
    },
  };
}

export async function resolveVisualDirective(
  {
    surface,
    source = 'live',
    profileId,
    featureIntent,
    visualSignals,
    environment,
  }: ResolveVisualDirectiveOptions,
): Promise<VisualDirectiveApiResponse> {
  const fetchedAt = new Date().toISOString();
  const liveFetch = await fetchAjkitVisualDirective({
    surface,
    profileId,
    featureIntent,
    visualSignals,
    environment,
  });

  return {
    surface,
    source,
    directive: liveFetch.directive,
    metadata: {
      fetchedAt,
      directiveId: liveFetch.directive.directive_id,
      visualProfileId: liveFetch.directive.visual_profile_id,
      transport: liveFetch.transport,
      endpoint: liveFetch.endpoint,
      ajkitPath: resolveAjkitRoot(),
    },
  };
}

export function readGenerationProfileFixture(surface: GenerationProfileSurface): A2uiGenerationProfile {
  return cloneProfile(profileFixtures[surface]);
}

export async function fetchAjkitGenerationProfile({
  surface,
  featureIntent = defaultFeatureIntents[surface],
}: {
  surface: GenerationProfileSurface;
  featureIntent?: string;
}): Promise<{ profile: A2uiGenerationProfile; transport: Exclude<ProfileTransport, 'fixture'>; endpoint?: string }> {
  const loopbackEndpoint = resolveAjkitLoopbackEndpoint();
  const cacheKey = createStableCacheKey({
    kind: 'generation-profile',
    surface,
    featureIntent,
    endpoint: loopbackEndpoint,
  });
  const cached = shouldCacheAjkitResponses() ? generationProfileCache.get(cacheKey) : undefined;
  if (cached) {
    return {
      ...cached,
      profile: cloneProfile(cached.profile),
    };
  }

  try {
    const profile = await ajkitGenerationProfileFetchers.loopback({
      surface,
      featureIntent,
      endpoint: loopbackEndpoint,
    });
    const fetched = {
      profile,
      transport: 'loopback-http',
      endpoint: loopbackEndpoint,
    } as const;
    if (shouldCacheAjkitResponses()) {
      generationProfileCache.set(cacheKey, {
        ...fetched,
        profile: cloneProfile(profile),
      });
    }
    return fetched;
  } catch (loopbackError) {
    if (requiresAjkitLoopback()) {
      throw new Error(
        `AJKit loopback MCP failed at ${loopbackEndpoint}: ${describeError(loopbackError)}\nAJKit stdio fallback disabled by A2UI_AJKIT_REQUIRE_LOOPBACK=1`,
      );
    }
    try {
      const profile = await ajkitGenerationProfileFetchers.stdio({ surface, featureIntent });
      const fetched = {
        profile,
        transport: 'stdio-fallback',
        endpoint: loopbackEndpoint,
      } as const;
      if (shouldCacheAjkitResponses()) {
        generationProfileCache.set(cacheKey, {
          ...fetched,
          profile: cloneProfile(profile),
        });
      }
      return fetched;
    } catch (stdioError) {
      throw new Error(
        [
          `AJKit loopback MCP failed at ${loopbackEndpoint}: ${describeError(loopbackError)}`,
          `AJKit stdio fallback failed: ${describeError(stdioError)}`,
        ].join('\n'),
      );
    }
  }
}

export const ajkitGenerationProfileFetchers = {
  loopback: fetchAjkitGenerationProfileFromLoopback,
  stdio: fetchAjkitGenerationProfileFromStdio,
};

export async function fetchAjkitExperienceDirective({
  surface,
  profileId,
  featureIntent = defaultFeatureIntents[surface],
  intent,
  actionContext,
  visualSignals,
  environment,
  allowedComponents,
  allowedActions,
  llmProvider,
  llmModel,
  llmReasoningEffort,
}: {
  surface: GenerationProfileSurface;
  profileId: string;
  featureIntent?: string;
  intent?: unknown;
  actionContext?: Record<string, unknown>;
  visualSignals: A2uiVisualSignal[];
  environment?: Record<string, unknown>;
  allowedComponents?: string[];
  allowedActions?: string[];
  llmProvider?: 'codex-cli' | 'lmstudio';
  llmModel?: string;
  llmReasoningEffort?: string;
}): Promise<{ directive: A2uiExperienceDirective; transport: DirectiveTransport; endpoint?: string }> {
  const loopbackEndpoint = resolveAjkitLoopbackEndpoint();
  const cacheKey = createStableCacheKey({
    kind: 'experience-directive',
    surface,
    profileId,
    featureIntent,
    intent,
    actionContext,
    visualSignals,
    environment,
    allowedComponents,
    allowedActions,
    llmProvider,
    llmModel,
    llmReasoningEffort,
    endpoint: loopbackEndpoint,
  });
  const cached = shouldCacheAjkitResponses() ? experienceDirectiveCache.get(cacheKey) : undefined;
  if (cached) {
    return {
      ...cached,
      directive: cloneJson(cached.directive),
    };
  }

  try {
    const directive = validateAjkitExperienceDirectiveResponse(await ajkitExperienceDirectiveFetchers.loopback({
      surface,
      profileId,
      featureIntent,
      intent,
      actionContext,
      visualSignals,
      environment,
      allowedComponents,
      allowedActions,
      llmProvider,
      llmModel,
      llmReasoningEffort,
      endpoint: loopbackEndpoint,
    }));
    const fetched = {
      directive,
      transport: 'loopback-http',
      endpoint: loopbackEndpoint,
    } as const;
    if (shouldCacheAjkitResponses()) {
      experienceDirectiveCache.set(cacheKey, {
        ...fetched,
        directive: cloneJson(directive),
      });
    }
    return fetched;
  } catch (loopbackError) {
    if (requiresAjkitLoopback()) {
      throw new Error(
        `AJKit experience directive loopback MCP failed at ${loopbackEndpoint}: ${describeError(loopbackError)}\nAJKit stdio fallback disabled by A2UI_AJKIT_REQUIRE_LOOPBACK=1`,
      );
    }
    try {
      const directive = validateAjkitExperienceDirectiveResponse(await ajkitExperienceDirectiveFetchers.stdio({
        surface,
        profileId,
        featureIntent,
        intent,
        actionContext,
        visualSignals,
        environment,
        allowedComponents,
        allowedActions,
        llmProvider,
        llmModel,
        llmReasoningEffort,
      }));
      const fetched = {
        directive,
        transport: 'stdio-fallback',
        endpoint: loopbackEndpoint,
      } as const;
      if (shouldCacheAjkitResponses()) {
        experienceDirectiveCache.set(cacheKey, {
          ...fetched,
          directive: cloneJson(directive),
        });
      }
      return fetched;
    } catch (stdioError) {
      throw new Error(
        [
          `AJKit experience directive loopback MCP failed at ${loopbackEndpoint}: ${describeError(loopbackError)}`,
          `AJKit experience directive stdio fallback failed: ${describeError(stdioError)}`,
        ].join('\n'),
      );
    }
  }
}

export const ajkitExperienceDirectiveFetchers = {
  loopback: fetchAjkitExperienceDirectiveFromLoopback,
  stdio: fetchAjkitExperienceDirectiveFromStdio,
};

export async function fetchAjkitVisualDirective({
  surface,
  profileId,
  featureIntent = defaultFeatureIntents[surface],
  visualSignals,
  environment,
}: {
  surface: GenerationProfileSurface;
  profileId: string;
  featureIntent?: string;
  visualSignals: A2uiVisualSignal[];
  environment?: Record<string, unknown>;
}): Promise<{ directive: A2uiVisualDirective; transport: Exclude<ProfileTransport, 'fixture'>; endpoint?: string }> {
  const loopbackEndpoint = resolveAjkitLoopbackEndpoint();
  const cacheKey = createStableCacheKey({
    kind: 'visual-directive',
    surface,
    profileId,
    featureIntent,
    visualSignals,
    environment,
    endpoint: loopbackEndpoint,
  });
  const cached = shouldCacheAjkitResponses() ? visualDirectiveCache.get(cacheKey) : undefined;
  if (cached) {
    return {
      ...cached,
      directive: cloneJson(cached.directive),
    };
  }

  try {
    const directive = validateAjkitVisualDirectiveResponse(await ajkitVisualDirectiveFetchers.loopback({
      surface,
      profileId,
      featureIntent,
      visualSignals,
      environment,
      endpoint: loopbackEndpoint,
    }));
    const fetched = {
      directive,
      transport: 'loopback-http',
      endpoint: loopbackEndpoint,
    } as const;
    if (shouldCacheAjkitResponses()) {
      visualDirectiveCache.set(cacheKey, {
        ...fetched,
        directive: cloneJson(directive),
      });
    }
    return fetched;
  } catch (loopbackError) {
    if (requiresAjkitLoopback()) {
      throw new Error(
        `AJKit visual directive loopback MCP failed at ${loopbackEndpoint}: ${describeError(loopbackError)}\nAJKit stdio fallback disabled by A2UI_AJKIT_REQUIRE_LOOPBACK=1`,
      );
    }
    try {
      const directive = validateAjkitVisualDirectiveResponse(await ajkitVisualDirectiveFetchers.stdio({
        surface,
        profileId,
        featureIntent,
        visualSignals,
        environment,
      }));
      const fetched = {
        directive,
        transport: 'stdio-fallback',
        endpoint: loopbackEndpoint,
      } as const;
      if (shouldCacheAjkitResponses()) {
        visualDirectiveCache.set(cacheKey, {
          ...fetched,
          directive: cloneJson(directive),
        });
      }
      return fetched;
    } catch (stdioError) {
      throw new Error(
        [
          `AJKit visual directive loopback MCP failed at ${loopbackEndpoint}: ${describeError(loopbackError)}`,
          `AJKit visual directive stdio fallback failed: ${describeError(stdioError)}`,
        ].join('\n'),
      );
    }
  }
}

export const ajkitVisualDirectiveFetchers = {
  loopback: fetchAjkitVisualDirectiveFromLoopback,
  stdio: fetchAjkitVisualDirectiveFromStdio,
};

export async function fetchAjkitGenerationProfileFromLoopback({
  surface,
  featureIntent = defaultFeatureIntents[surface],
  endpoint = resolveAjkitLoopbackEndpoint(),
}: {
  surface: GenerationProfileSurface;
  featureIntent?: string;
  endpoint?: string;
}): Promise<A2uiGenerationProfile> {
  const client = new Client({
    name: 'a2ui-local-gemma-generation-profile-client',
    version: '1.0.0',
  });
  const transport = new StreamableHTTPClientTransport(new URL(endpoint));

  try {
    await withTimeout(client.connect(transport), 5_000);
    const result = await withTimeout(
      client.callTool({
        name: 'get_a2ui_generation_profile',
        arguments: {
          feature_intent: featureIntent,
          surface_domain: surface,
        },
      }),
      5_000,
    );
    return validateAjkitProfileResponse(stripMcpEnvelope(result.structuredContent ?? result), surface);
  } finally {
    await transport.close();
  }
}

export async function fetchAjkitGenerationProfileFromStdio({
  surface,
  featureIntent = defaultFeatureIntents[surface],
}: {
  surface: GenerationProfileSurface;
  featureIntent?: string;
}): Promise<A2uiGenerationProfile> {
  const ajkitRoot = resolveAjkitRoot();
  const transport = new StdioClientTransport({
    command: 'npm',
    args: ['--prefix', ajkitRoot, 'run', 'mcp:stdio'],
    cwd: ajkitRoot,
    stderr: 'pipe',
  });
  const stderrChunks: string[] = [];
  transport.stderr?.on('data', (chunk: Buffer | string) => {
    stderrChunks.push(chunk.toString());
  });

  const client = new Client({
    name: 'a2ui-local-gemma-generation-profile-client',
    version: '1.0.0',
  });

  try {
    await withTimeout(client.connect(transport), 5_000);
    const result = await withTimeout(
      client.callTool({
        name: 'get_a2ui_generation_profile',
        arguments: {
          feature_intent: featureIntent,
          surface_domain: surface,
        },
      }),
      5_000,
    );
    return validateAjkitProfileResponse(stripMcpEnvelope(result.structuredContent ?? result), surface);
  } catch (error) {
    const stderr = stderrChunks.join('').trim();
    const suffix = stderr ? `\nAJKit MCP stderr:\n${stderr}` : '';
    throw new Error(`${error instanceof Error ? error.message : String(error)}${suffix}`);
  } finally {
    await transport.close();
  }
}

export async function fetchAjkitExperienceDirectiveFromLoopback({
  surface,
  profileId,
  featureIntent = defaultFeatureIntents[surface],
  intent,
  actionContext,
  visualSignals,
  environment,
  allowedComponents,
  allowedActions,
  llmProvider,
  llmModel,
  llmReasoningEffort,
  endpoint = resolveAjkitLoopbackEndpoint(),
}: {
  surface: GenerationProfileSurface;
  profileId: string;
  featureIntent?: string;
  intent?: unknown;
  actionContext?: Record<string, unknown>;
  visualSignals: A2uiVisualSignal[];
  environment?: Record<string, unknown>;
  allowedComponents?: string[];
  allowedActions?: string[];
  llmProvider?: 'codex-cli' | 'lmstudio';
  llmModel?: string;
  llmReasoningEffort?: string;
  endpoint?: string;
}): Promise<A2uiExperienceDirective> {
  const client = new Client({
    name: 'a2ui-local-gemma-experience-directive-client',
    version: '1.0.0',
  });
  const transport = new StreamableHTTPClientTransport(new URL(endpoint));

  try {
    await withTimeout(client.connect(transport), 5_000);
    const result = await withTimeout(
      client.callTool({
        name: 'resolve_a2ui_experience_directive',
        arguments: {
          feature_intent: featureIntent,
          surface_domain: surface,
          profile_id: profileId,
          intent,
          visual_signals: visualSignals,
          ...(actionContext ? { action_context: actionContext } : {}),
          ...(environment ? { environment } : {}),
          ...(allowedComponents ? { approved_components: allowedComponents } : {}),
          ...(allowedActions ? { approved_actions: allowedActions } : {}),
          ...(llmProvider ? { llm_provider: llmProvider } : {}),
          ...(llmModel ? { llm_model: llmModel } : {}),
          ...(llmReasoningEffort ? { llm_reasoning_effort: llmReasoningEffort } : {}),
        },
      }),
      readAjkitExperienceDirectiveTimeoutMs(),
    );
    return validateAjkitExperienceDirectiveResponse(stripMcpEnvelope(result.structuredContent ?? result));
  } finally {
    await transport.close();
  }
}

export async function fetchAjkitExperienceDirectiveFromStdio({
  surface,
  profileId,
  featureIntent = defaultFeatureIntents[surface],
  intent,
  actionContext,
  visualSignals,
  environment,
  allowedComponents,
  allowedActions,
  llmProvider,
  llmModel,
  llmReasoningEffort,
}: {
  surface: GenerationProfileSurface;
  profileId: string;
  featureIntent?: string;
  intent?: unknown;
  actionContext?: Record<string, unknown>;
  visualSignals: A2uiVisualSignal[];
  environment?: Record<string, unknown>;
  allowedComponents?: string[];
  allowedActions?: string[];
  llmProvider?: 'codex-cli' | 'lmstudio';
  llmModel?: string;
  llmReasoningEffort?: string;
}): Promise<A2uiExperienceDirective> {
  const ajkitRoot = resolveAjkitRoot();
  const transport = new StdioClientTransport({
    command: 'npm',
    args: ['--prefix', ajkitRoot, 'run', 'mcp:stdio'],
    cwd: ajkitRoot,
    stderr: 'pipe',
  });
  const stderrChunks: string[] = [];
  transport.stderr?.on('data', (chunk: Buffer | string) => {
    stderrChunks.push(chunk.toString());
  });

  const client = new Client({
    name: 'a2ui-local-gemma-experience-directive-client',
    version: '1.0.0',
  });

  try {
    await withTimeout(client.connect(transport), 5_000);
    const result = await withTimeout(
      client.callTool({
        name: 'resolve_a2ui_experience_directive',
        arguments: {
          feature_intent: featureIntent,
          surface_domain: surface,
          profile_id: profileId,
          intent,
          visual_signals: visualSignals,
          ...(actionContext ? { action_context: actionContext } : {}),
          ...(environment ? { environment } : {}),
          ...(allowedComponents ? { approved_components: allowedComponents } : {}),
          ...(allowedActions ? { approved_actions: allowedActions } : {}),
          ...(llmProvider ? { llm_provider: llmProvider } : {}),
          ...(llmModel ? { llm_model: llmModel } : {}),
          ...(llmReasoningEffort ? { llm_reasoning_effort: llmReasoningEffort } : {}),
        },
      }),
      readAjkitExperienceDirectiveTimeoutMs(),
    );
    return validateAjkitExperienceDirectiveResponse(stripMcpEnvelope(result.structuredContent ?? result));
  } catch (error) {
    const stderr = stderrChunks.join('').trim();
    const suffix = stderr ? `\nAJKit MCP stderr:\n${stderr}` : '';
    throw new Error(`${error instanceof Error ? error.message : String(error)}${suffix}`);
  } finally {
    await transport.close();
  }
}

export async function fetchAjkitVisualDirectiveFromLoopback({
  surface,
  profileId,
  featureIntent = defaultFeatureIntents[surface],
  visualSignals,
  environment,
  endpoint = resolveAjkitLoopbackEndpoint(),
}: {
  surface: GenerationProfileSurface;
  profileId: string;
  featureIntent?: string;
  visualSignals: A2uiVisualSignal[];
  environment?: Record<string, unknown>;
  endpoint?: string;
}): Promise<A2uiVisualDirective> {
  const client = new Client({
    name: 'a2ui-local-gemma-visual-directive-client',
    version: '1.0.0',
  });
  const transport = new StreamableHTTPClientTransport(new URL(endpoint));

  try {
    await withTimeout(client.connect(transport), 5_000);
    const result = await withTimeout(
      client.callTool({
        name: 'resolve_a2ui_visual_directive',
        arguments: {
          feature_intent: featureIntent,
          surface_domain: surface,
          profile_id: profileId,
          visual_signals: visualSignals,
          ...(environment ? { environment } : {}),
        },
      }),
      5_000,
    );
    return validateAjkitVisualDirectiveResponse(stripMcpEnvelope(result.structuredContent ?? result));
  } finally {
    await transport.close();
  }
}

export async function fetchAjkitVisualDirectiveFromStdio({
  surface,
  profileId,
  featureIntent = defaultFeatureIntents[surface],
  visualSignals,
  environment,
}: {
  surface: GenerationProfileSurface;
  profileId: string;
  featureIntent?: string;
  visualSignals: A2uiVisualSignal[];
  environment?: Record<string, unknown>;
}): Promise<A2uiVisualDirective> {
  const ajkitRoot = resolveAjkitRoot();
  const transport = new StdioClientTransport({
    command: 'npm',
    args: ['--prefix', ajkitRoot, 'run', 'mcp:stdio'],
    cwd: ajkitRoot,
    stderr: 'pipe',
  });
  const stderrChunks: string[] = [];
  transport.stderr?.on('data', (chunk: Buffer | string) => {
    stderrChunks.push(chunk.toString());
  });

  const client = new Client({
    name: 'a2ui-local-gemma-visual-directive-client',
    version: '1.0.0',
  });

  try {
    await withTimeout(client.connect(transport), 5_000);
    const result = await withTimeout(
      client.callTool({
        name: 'resolve_a2ui_visual_directive',
        arguments: {
          feature_intent: featureIntent,
          surface_domain: surface,
          profile_id: profileId,
          visual_signals: visualSignals,
          ...(environment ? { environment } : {}),
        },
      }),
      5_000,
    );
    return validateAjkitVisualDirectiveResponse(stripMcpEnvelope(result.structuredContent ?? result));
  } catch (error) {
    const stderr = stderrChunks.join('').trim();
    const suffix = stderr ? `\nAJKit MCP stderr:\n${stderr}` : '';
    throw new Error(`${error instanceof Error ? error.message : String(error)}${suffix}`);
  } finally {
    await transport.close();
  }
}

export function resolveAjkitRoot() {
  return process.env.AJKIT_PATH ?? '/Users/mike/AgenticJudgmentKit';
}

export function resolveAjkitLoopbackEndpoint() {
  if (process.env.AJKIT_MCP_URL?.trim()) {
    return process.env.AJKIT_MCP_URL.trim();
  }

  const host = process.env.JUDGMENTKIT_MCP_HOST?.trim() || '127.0.0.1';
  const port = process.env.JUDGMENTKIT_MCP_PORT?.trim() || '8765';
  return `http://${host}:${port}/mcp`;
}

export async function assertAjkitLoopbackReady() {
  const endpoint = resolveAjkitLoopbackEndpoint();
  try {
    await fetchAjkitGenerationProfileFromLoopback({
      surface: 'restaurant',
      endpoint,
      featureIntent: defaultFeatureIntents.restaurant,
    });
  } catch (error) {
    throw new Error(`AJKit loopback MCP is not ready at ${endpoint}: ${describeError(error)}`);
  }

  return endpoint;
}

function stripMcpEnvelope(value: unknown) {
  if (!isRecord(value)) {
    return value;
  }

  const { source_url: _sourceUrl, retrieved_at: _retrievedAt, status: _status, ...rest } = value;
  return rest;
}

function cloneProfile(profile: A2uiGenerationProfile) {
  return JSON.parse(JSON.stringify(profile)) as A2uiGenerationProfile;
}

function cloneJson<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function attachAuthorityPacketTransport(
  directive: A2uiExperienceDirective,
  transport: DirectiveTransport,
  endpoint?: string,
): A2uiExperienceDirective {
  const packet = readAuthorityPacket(directive.provenance.authority_packet);
  if (!packet) {
    return directive;
  }

  const transportForPacket: A2uiAuthorityPacket['transport'] = transport === 'mocked' ? packet.transport : transport;
  const authorityPacket: A2uiAuthorityPacket & { endpoint?: string } = {
    ...packet,
    transport: transportForPacket,
    ...(endpoint ? { endpoint } : {}),
    directive: {
      ...packet.directive,
      fallback: transport === 'validated-neutral-fallback' || packet.directive.fallback,
    },
  };

  return {
    ...directive,
    provenance: {
      ...directive.provenance,
      authority_packet: authorityPacket,
    },
  };
}

function readAuthorityPacket(value: unknown): A2uiAuthorityPacket | null {
  if (!isRecord(value) || value.kind !== 'a2ui_authority_packet') {
    return null;
  }

  return value as A2uiAuthorityPacket;
}

export function clearAjkitResponseCaches() {
  generationProfileCache.clear();
  experienceDirectiveCache.clear();
  visualDirectiveCache.clear();
}

function shouldCacheAjkitResponses() {
  return process.env.A2UI_AJKIT_CACHE === '1';
}

function requiresAjkitLoopback() {
  return process.env.A2UI_AJKIT_REQUIRE_LOOPBACK === '1';
}

function createStableCacheKey(value: unknown) {
  return stableStringify(value);
}

function stableStringify(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableStringify(item)).join(',')}]`;
  }

  if (isRecord(value)) {
    return `{${Object.keys(value)
      .sort()
      .filter((key) => value[key] !== undefined)
      .map((key) => `${JSON.stringify(key)}:${stableStringify(value[key])}`)
      .join(',')}}`;
  }

  return JSON.stringify(value);
}

function validateAjkitProfileResponse(value: unknown, surface: GenerationProfileSurface) {
  const profile = value as A2uiGenerationProfile;

  if (profile.kind !== 'a2ui_generation_profile') {
    throw new Error('AJKit MCP did not return a2ui_generation_profile.');
  }

  if (profile.surface_domain !== surface) {
    throw new Error(`AJKit MCP returned ${profile.surface_domain}, expected ${surface}.`);
  }

  if (profile.visual_rules?.recipe_id !== 'elevated-consistent-v1') {
    throw new Error('AJKit MCP did not return the approved visual recipe.');
  }

  return profile;
}

function createLocalExperienceFallback({
  surface,
  profileId,
  featureIntent,
  intent,
  actionContext,
  visualSignals,
  allowedComponents = ['Column', 'Row', 'Card', 'Text', 'TextField', 'Button'],
  allowedActions = [],
  llmProvider,
  llmModel,
  llmReasoningEffort,
  fallbackReason,
}: {
  surface: GenerationProfileSurface;
  profileId: string;
  featureIntent?: string;
  intent?: unknown;
  actionContext?: Record<string, unknown>;
  visualSignals: A2uiVisualSignal[];
  allowedComponents?: string[];
  allowedActions?: string[];
  llmProvider?: 'codex-cli' | 'lmstudio';
  llmModel?: string;
  llmReasoningEffort?: string;
  fallbackReason: string;
}): A2uiExperienceDirective {
  void featureIntent;
  void intent;
  void actionContext;
  void visualSignals;
  const visualProfileId: A2uiVisualDirective['visual_profile_id'] = 'neutral.default.v1';
  return validateA2uiExperienceDirectiveCandidate({
    version: '1.0.0',
    kind: 'a2ui_experience_directive',
    directive_id: `${profileId}.experience.${visualProfileId}`,
    visual: {
      visual_profile_id: visualProfileId,
      tokens: visualProfileTokens[visualProfileId],
      component_recipes: {
        'Button.primary': 'solid-accent',
        'Button.secondary': 'outline-neutral',
        Card: 'quiet-surface',
        'Tabs.active': 'accent-tab',
      },
      semantic_hints: createLocalFallbackSemanticHints(),
    },
    layout: createLocalFallbackLayout(),
    content: createLocalFallbackContent(visualProfileId),
    interaction: {
      primary_action_emphasis: 'first-approved-action',
      secondary_action_treatment: 'outline-neutral',
      continuation_focus: 'Refresh the surface around the user action while preserving safe product affordances.',
      no_side_effects_reminder: 'Generated actions describe UI state only and must not claim real external side effects.',
    },
    constraints: {
      approved_components: allowedComponents,
      approved_actions: allowedActions,
      contrast: 'wcag-aa',
      maxAccentColors: 2,
      noRawCss: true,
      noClassNames: true,
    },
    provenance: {
      resolver_tool: 'resolve_a2ui_experience_directive',
      generation_profile_id: profileId,
      model_provider: 'fallback',
      model: llmProvider && llmModel
        ? `a2ui-local-validated-fallback-after-${llmProvider}:${llmModel}:${llmReasoningEffort ?? 'default'}`
        : 'a2ui-local-validated-fallback',
      fallback_reason: sanitizeFallbackReason(fallbackReason),
    },
    rationale: [
      `A2UI used a validated local fallback for ${surface} because AJKit experience directive resolution failed.`,
      'No entity-specific palette, named-domain lookup, or fake contextual styling was applied.',
    ],
  });
}

function createLocalFallbackLayout(): A2uiExperienceDirective['layout'] {
  return {
    density: 'comfortable',
    grouping: 'quiet cards',
    priority_sections: ['summary', 'details', 'options'],
    repeated_entity_presentation: 'cards',
  };
}

function createLocalFallbackContent(
  _visualProfileId: A2uiVisualDirective['visual_profile_id'],
): A2uiExperienceDirective['content'] {
  return {
    tone: 'neutral, practical, fallback',
    framing: 'Frame the generated UI around the validated product structure and safe next actions without claiming contextual styling.',
    section_labels: {
      details: 'Context',
      context: 'Context',
      criteria: 'Decision criteria',
      items: 'Options',
    },
    empty_state: 'Generate a neutral A2UI surface.',
    loading_state: 'Resolving neutral fallback direction.',
    error_state: 'The neutral fallback surface could not be adapted.',
  };
}

function createLocalFallbackSemanticHints() {
  return {
    imagery: ['neutral surface evidence'],
    iconography: ['list-check', 'arrow-right'],
  };
}

function validateAjkitVisualDirectiveResponse(value: unknown) {
  return validateA2uiVisualDirectiveCandidate(value);
}

function validateAjkitExperienceDirectiveResponse(value: unknown) {
  return validateA2uiExperienceDirectiveCandidate(value);
}

function sanitizeFallbackReason(value: string) {
  return value
    .replace(/[{};]/g, ',')
    .replace(/<[^>]+>/g, '')
    .replace(/\s+/g, ' ')
    .slice(0, 420)
    .trim();
}

const visualProfileTokens: Record<A2uiVisualDirective['visual_profile_id'], A2uiVisualDirective['tokens']> = {
  'neutral.default.v1': {
    accentPrimary: '#111111',
    accentSecondary: '#3F3F46',
    surface: '#FFFFFF',
    surfaceMuted: '#F4F4F5',
    text: '#18181B',
    border: '#D4D4D8',
    focusRing: '#52525B',
  },
  'neutral.warm.v1': {
    accentPrimary: '#9A3412',
    accentSecondary: '#B45309',
    surface: '#FFFBF5',
    surfaceMuted: '#FEF3C7',
    text: '#1C1917',
    border: '#FED7AA',
    focusRing: '#EA580C',
  },
  'neutral.cool.v1': {
    accentPrimary: '#075985',
    accentSecondary: '#0F766E',
    surface: '#F8FAFC',
    surfaceMuted: '#E0F2FE',
    text: '#0F172A',
    border: '#BAE6FD',
    focusRing: '#0284C7',
  },
  'state.urgent.v1': {
    accentPrimary: '#B91C1C',
    accentSecondary: '#DC2626',
    surface: '#FEF2F2',
    surfaceMuted: '#FEE2E2',
    text: '#1F2937',
    border: '#FCA5A5',
    focusRing: '#DC2626',
  },
};

function withTimeout<T>(promise: Promise<T>, timeoutMs: number) {
  return Promise.race([
    promise,
    new Promise<T>((_, reject) => {
      setTimeout(() => reject(new Error(`Timed out after ${timeoutMs}ms.`)), timeoutMs);
    }),
  ]);
}

function readAjkitExperienceDirectiveTimeoutMs() {
  const parsed = Number(process.env.A2UI_AJKIT_EXPERIENCE_DIRECTIVE_TIMEOUT_MS ?? 20_000);
  return Number.isFinite(parsed) && parsed >= 5_000 ? parsed : 20_000;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function describeError(error: unknown) {
  return error instanceof Error ? error.message : String(error);
}
