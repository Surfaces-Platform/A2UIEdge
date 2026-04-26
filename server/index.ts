import express from 'express';
import { fileURLToPath } from 'node:url';
import { ZodError } from 'zod';
import { compileRestaurantIntentToA2ui } from '../shared/a2uiCompiler';
import { compileCandidateReviewIntentToA2ui } from '../shared/candidateReviewA2uiCompiler';
import { compileEventOpsIntentToA2ui } from '../shared/eventOpsA2uiCompiler';
import { compileHomeProjectIntentToA2ui } from '../shared/homeProjectA2uiCompiler';
import { compileIssueTriageIntentToA2ui } from '../shared/issueTriageA2uiCompiler';
import { compileLessonPlanIntentToA2ui } from '../shared/lessonPlanA2uiCompiler';
import { compileTravelIntentToA2ui } from '../shared/travelA2uiCompiler';
import {
  assertLlmProviderReady,
  codexModel,
  codexReasoningEffort,
  defaultCodexReasoningOptions,
  defaultLmStudioReasoningOptions,
  defaultLlmProvider,
  generateCandidateReviewIntent,
  generateEventOpsIntent,
  generateHomeProjectIntent,
  generateIssueTriageIntent,
  generateLessonPlanIntent,
  generateRestaurantIntent,
  generateTravelIntent,
  listCodexModels,
  listLmStudioModelEntries,
  lmStudioModel,
  lmStudioReasoningEffort,
  type A2uiLlmProvider,
  type LlmProviderSelection,
  type ModelCatalogEntry,
} from './lmStudio';
import {
  loadGenerationProfile,
  resolveExperienceDirective,
  resolveVisualDirective,
  type ExperienceDirectiveApiResponse,
  type LoadGenerationProfileOptions,
  type ResolveExperienceDirectiveOptions,
  type ResolveVisualDirectiveOptions,
  type VisualDirectiveApiResponse,
} from './ajkitProfiles';
import {
  validateIntentAgainstProfile,
  validateMessagesAgainstProfile,
} from '../shared/a2ui-generation-profiles/core/validate';
import { applyActionContextToIntent } from '../shared/a2uiActionContextOverlay';
import {
  buildA2uiContinuationCoherencePrompt,
  buildA2uiRepeatedEntityRepairPrompt,
  findA2uiContinuationCoherenceIssues,
  getA2uiContinuationSuppressedPaths,
  a2uiContinuationRecoveryUserMessage,
  type A2uiContinuationCoherenceIssue,
  type A2uiContinuationCoherenceMetadata,
} from '../shared/a2uiContinuationCoherence';
import {
  buildA2uiContinuationRecoveryIntent,
  compileA2uiContinuationRecoverySurface,
  createA2uiContinuationRecoveryActionContext,
} from '../shared/a2uiContinuationRecovery';
import type {
  A2uiGenerationProfile,
  A2uiGenerationProfileValidation,
} from '../shared/a2ui-generation-profiles/core/types';
import { extractA2uiVisualSignals } from '../shared/a2uiVisualSignals';
import {
  experienceDirectiveToVisualDirective,
  type A2uiAuthorityPacket,
  type A2uiCompilerOptions,
  type A2uiExperienceDirective,
  type A2uiVisualDirective,
  type A2uiVisualSignal,
} from '../shared/a2uiVisualRules';
import {
  getA2uiSurfaceActionLabels,
  isProductExperiment,
  productExperiments,
} from '../shared/a2uiSurfaceContracts';
import {
  createRestaurantDatasetSourceResponse,
  loadRestaurantDataset,
  parseRestaurantDatasetCity,
  type RestaurantDatasetReady,
} from './restaurantDataset';
import type { CandidateReviewUiIntent } from '../shared/candidateReviewIntent';
import type { EventOpsUiIntent } from '../shared/eventOpsIntent';
import type { HomeProjectUiIntent } from '../shared/homeProjectIntent';
import type { IssueTriageUiIntent } from '../shared/issueTriageIntent';
import type { LessonPlanUiIntent } from '../shared/lessonPlanIntent';
import type { RestaurantUiIntent } from '../shared/restaurantIntent';
import type { TravelUiIntent } from '../shared/travelIntent';

const port = Number(process.env.PORT ?? 8787);
const experiments = [
  ...productExperiments,
] as const;
type Experiment = (typeof experiments)[number];
type ProfileSurface = Experiment;
type ProfileSource = 'fixture' | 'live';
type GeneratedSurface = {
  intent: unknown;
  a2uiMessages: Record<string, unknown>[];
  restaurantDataset?: RestaurantDatasetReady;
  continuationCoherence?: A2uiContinuationCoherenceMetadata;
  visualSignals?: A2uiVisualSignal[];
  experienceDirective?: A2uiExperienceDirective;
  experienceDirectiveMetadata?: ExperienceDirectiveApiResponse['metadata'];
  visualDirective?: A2uiVisualDirective;
  visualDirectiveMetadata?: VisualDirectiveApiResponse['metadata'];
};
type StylePreviewPayload = {
  experiment: Experiment;
  llmProvider: A2uiLlmProvider;
  llmModel: string;
  llmReasoningEffort: string;
  profileSource: 'live';
  profileSurface: ProfileSurface;
  profileMetadata: Awaited<ReturnType<typeof loadGenerationProfile>>['metadata'];
  profileVisualRules?: A2uiGenerationProfile['visual_rules'];
  visualSignals: A2uiVisualSignal[];
  experienceDirective?: A2uiExperienceDirective;
  experienceDirectiveMetadata?: ExperienceDirectiveApiResponse['metadata'];
  visualDirective?: A2uiVisualDirective;
  visualDirectiveMetadata?: VisualDirectiveApiResponse['metadata'];
  authorityPacket?: A2uiAuthorityPacket;
  warnings: string[];
  metrics: {
    latencyMs: number;
    model: string;
    reasoningEffort: string;
    provider?: A2uiLlmProvider;
    stages: TimingStages;
  };
};
type ProfileValidationResult = {
  intent: A2uiGenerationProfileValidation;
  messages: A2uiGenerationProfileValidation;
};
type ProfileRepair = {
  attempted: boolean;
  status: 'not-needed' | 'passed' | 'failed';
  issueCount: number;
};
type TimingStages = Record<string, number>;
type LatencyTarget = {
  targetMs: number;
  status: 'pass' | 'warn';
  actualMs: number;
};
type MeasureStage = <T>(name: string, work: () => Promise<T>) => Promise<T>;
type MeasureSyncStage = <T>(name: string, work: () => T) => T;
type IntentAction = {
  id: string;
  label: string;
};
type PreparedIntentForCompilation = {
  intent: unknown;
  restaurantDataset?: RestaurantDatasetReady;
  actionContextForCompilation?: Record<string, unknown>;
  continuationCoherence?: A2uiContinuationCoherenceMetadata;
  compileMessages?: (compilerOptions: A2uiCompilerOptions) => Record<string, unknown>[];
};
type GenerationOptions = {
  generationProfile?: A2uiGenerationProfile | null;
} & Required<LlmProviderSelection>;

type ServerDeps = {
  assertLlmProviderReady: typeof assertLlmProviderReady;
  generateRestaurantIntent: typeof generateRestaurantIntent;
  generateTravelIntent: typeof generateTravelIntent;
  generateCandidateReviewIntent: typeof generateCandidateReviewIntent;
  generateIssueTriageIntent: typeof generateIssueTriageIntent;
  generateEventOpsIntent: typeof generateEventOpsIntent;
  generateLessonPlanIntent: typeof generateLessonPlanIntent;
  generateHomeProjectIntent: typeof generateHomeProjectIntent;
  loadGenerationProfile: (options: LoadGenerationProfileOptions) => Promise<Awaited<ReturnType<typeof loadGenerationProfile>>>;
  resolveExperienceDirective?: (options: ResolveExperienceDirectiveOptions) => Promise<ExperienceDirectiveApiResponse>;
  resolveVisualDirective?: (options: ResolveVisualDirectiveOptions) => Promise<VisualDirectiveApiResponse>;
  listCodexModels: typeof listCodexModels;
  listLmStudioModelEntries: typeof listLmStudioModelEntries;
  defaultLlmProvider: A2uiLlmProvider;
  codexModel: string;
  lmStudioModel: string;
  codexReasoningEffort: string;
  lmStudioReasoningEffort: string;
};

const generatedIntentCache = new Map<string, unknown>();

const experimentListText = experiments.map((value) => `"${value}"`).join(', ');

function parseExperiment(value: unknown): Experiment {
  if (value === undefined) {
    return 'restaurant';
  }

  if (isProductExperiment(value)) {
    return value as Experiment;
  }

  throw new Error(`Request body experiment must be one of ${experimentListText}.`);
}

function parseProfileSurface(value: unknown): ProfileSurface {
  if (value === undefined) {
    return 'restaurant';
  }

  if (experiments.includes(value as Experiment)) {
    return value as ProfileSurface;
  }

  throw new Error(`Query param surface must be one of ${experimentListText}.`);
}

function parseProfileSource(value: unknown): ProfileSource {
  if (value === undefined) {
    return 'fixture';
  }

  if (value === 'fixture' || value === 'live') {
    return value;
  }

  throw new Error('Query param source must be either "fixture" or "live".');
}

function parseQueryString(value: unknown, fallback: string) {
  if (value === undefined) {
    return fallback;
  }

  if (typeof value === 'string' && value.trim().length > 0) {
    return value.trim();
  }

  throw new Error('Query param must be a non-empty string when provided.');
}

function parseAjkitMcpEnabled(value: unknown): boolean {
  if (value === undefined) {
    return false;
  }

  if (typeof value === 'boolean') {
    return value;
  }

  throw new Error('Request body ajkitMcpEnabled must be a boolean when provided.');
}

function parseLlmProvider(value: unknown, fallback: A2uiLlmProvider): A2uiLlmProvider {
  if (value === undefined) {
    return fallback;
  }

  if (value === 'codex-cli' || value === 'lmstudio') {
    return value;
  }

  throw new Error('Request body llmProvider must be either "codex-cli" or "lmstudio" when provided.');
}

function parseOptionalModel(value: unknown, fieldName: string): string | undefined {
  if (value === undefined) {
    return undefined;
  }

  if (typeof value === 'string' && value.trim().length > 0) {
    return value.trim();
  }

  throw new Error(`Request body ${fieldName} must be a non-empty string when provided.`);
}

function createGenerationOptions({
  generationProfile,
  llmProvider,
  codexModel: selectedCodexModel,
  lmStudioModel: selectedLmStudioModel,
  codexReasoningEffort: selectedCodexReasoningEffort,
  lmStudioReasoningEffort: selectedLmStudioReasoningEffort,
}: {
  generationProfile?: A2uiGenerationProfile | null;
  llmProvider: A2uiLlmProvider;
  codexModel: string;
  lmStudioModel: string;
  codexReasoningEffort: string;
  lmStudioReasoningEffort: string;
}): GenerationOptions {
  return {
    generationProfile: generationProfile ?? null,
    llmProvider,
    codexModel: selectedCodexModel,
    lmStudioModel: selectedLmStudioModel,
    codexReasoningEffort: selectedCodexReasoningEffort,
    lmStudioReasoningEffort: selectedLmStudioReasoningEffort,
  };
}

function selectedModelFromGenerationOptions(options: GenerationOptions) {
  return options.llmProvider === 'codex-cli' ? options.codexModel : options.lmStudioModel;
}

function selectedReasoningFromGenerationOptions(options: GenerationOptions) {
  return options.llmProvider === 'codex-cli'
    ? options.codexReasoningEffort
    : options.lmStudioReasoningEffort;
}

function parseActionContext(value: unknown): Record<string, unknown> | undefined {
  if (value === undefined) {
    return undefined;
  }

  if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
    return value as Record<string, unknown>;
  }

  throw new Error('Request body actionContext must be an object when provided.');
}

class AjkitProfileRepairError extends Error {
  constructor(
    message: string,
    readonly details: unknown,
    readonly profileRepair: ProfileRepair,
  ) {
    super(message);
  }
}

function formatJson(value: unknown) {
  return JSON.stringify(value ?? null, null, 2);
}

function isAction(value: unknown): value is IntentAction {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    typeof (value as { id?: unknown }).id === 'string' &&
    typeof (value as { label?: unknown }).label === 'string'
  );
}

function normalizeProductActionAffordances({
  experiment,
  intent,
  profile,
}: {
  experiment: Experiment;
  intent: unknown;
  profile: A2uiGenerationProfile | null;
}) {
  if (typeof intent !== 'object' || intent === null || Array.isArray(intent)) {
    return intent;
  }

  const record = intent as Record<string, unknown>;
  const rawActions = Array.isArray(record.primaryActions) ? record.primaryActions : [];
  if (rawActions.some((action) => !isAction(action))) {
    return intent;
  }

  const labels = getA2uiSurfaceActionLabels(experiment);
  const contractActionIds = Object.keys(labels);
  const allowedProfileActionIds = profile?.action_rules.allowed_event_ids ?? contractActionIds;
  const allowedActionIds = new Set(allowedProfileActionIds);
  const existingActions = rawActions.filter(isAction);
  if (existingActions.some((action) => !allowedActionIds.has(action.id))) {
    return intent;
  }

  const maxPrimaryActions = profile?.layout_rules.max_primary_actions ?? contractActionIds.length;
  const approvedActions = allowedProfileActionIds
    .filter((id) => labels[id])
    .slice(0, maxPrimaryActions)
    .map((id) => ({ id, label: labels[id] }));

  if (approvedActions.length === 0) {
    return intent;
  }

  const unchanged =
    existingActions.length === approvedActions.length &&
    approvedActions.every(
      (action, index) =>
        existingActions[index]?.id === action.id && existingActions[index]?.label === action.label,
    );

  if (unchanged) {
    return intent;
  }

  return {
    ...record,
    primaryActions: approvedActions,
  };
}

function normalizeProductIntentForDisplay({
  experiment,
  promptText,
  intent,
  actionContext,
}: {
  experiment: Experiment;
  promptText: string;
  intent: unknown;
  actionContext?: Record<string, unknown>;
}) {
  const record = readRecord(intent);
  if (!record) {
    return intent;
  }

  if (experiment === 'restaurant') {
    return normalizeRestaurantIntentForDisplay({ promptText, intent: record, actionContext });
  }

  return normalizeGenericIntentText({
    experiment,
    intent: record,
  });
}

function overlayRestaurantDatasetOnIntent({
  experiment,
  intent,
  restaurantDataset,
}: {
  experiment: Experiment;
  intent: unknown;
  restaurantDataset?: RestaurantDatasetReady;
}) {
  if (experiment !== 'restaurant' || !restaurantDataset) {
    return intent;
  }

  const record = readRecord(intent);
  if (!record) {
    return intent;
  }

  const cuisine = readString(record.cuisine);
  const location = readString(record.location);
  const selectedRestaurants = selectRestaurantDatasetCandidates({
    restaurants: restaurantDataset.restaurants,
    cuisine,
    location,
  });

  return {
    ...record,
    location: isMissingRestaurantLocation(readString(record.location)) ? 'San Francisco' : record.location,
    restaurants: selectedRestaurants,
  };
}

function selectRestaurantDatasetCandidates({
  restaurants,
  cuisine,
  location,
}: {
  restaurants: RestaurantUiIntent['restaurants'];
  cuisine?: string;
  location?: string;
}) {
  const explicitLocation = normalizeExplicitRestaurantLocation(location);

  if (!cuisine || cuisine.toLowerCase() === 'restaurant') {
    if (explicitLocation) {
      const locationMatches = restaurants.filter((restaurant) =>
        restaurantMatchesLocation(restaurant, explicitLocation),
      );
      if (locationMatches.length === 0) {
        return [createRestaurantDatasetNoMatchCandidate({ location })];
      }
      return locationMatches.slice(0, 4);
    }

    return restaurants.slice(0, 4);
  }

  const requestedCuisine = cuisine.toLowerCase();
  const cuisineMatches = restaurants.filter((restaurant) => {
    const candidateCuisine = restaurant.cuisine.toLowerCase();
    return candidateCuisine.includes(requestedCuisine) || requestedCuisine.includes(candidateCuisine);
  });

  if (cuisineMatches.length === 0) {
    return [createRestaurantDatasetNoMatchCandidate({ cuisine, location })];
  }

  if (explicitLocation) {
    const locationMatches = cuisineMatches.filter((restaurant) =>
      restaurantMatchesLocation(restaurant, explicitLocation),
    );
    if (locationMatches.length === 0) {
      return [createRestaurantDatasetNoMatchCandidate({ cuisine, location })];
    }
    return locationMatches.slice(0, 4);
  }

  return cuisineMatches.slice(0, 4);
}

function createRestaurantDatasetNoMatchCandidate({
  cuisine,
  location,
}: {
  cuisine?: string;
  location?: string;
} = {}): RestaurantUiIntent['restaurants'][number] {
  const displayCuisine = cuisine ? titleCase(cuisine) : 'Restaurant';
  const displayLocation = location && !isMissingRestaurantLocation(location) ? titleCase(location) : 'San Francisco';
  const name = cuisine
    ? `No local ${displayCuisine} matches${displayLocation ? ` near ${displayLocation}` : ''}`
    : `No local matches near ${displayLocation}`;

  return [
    {
      id: slugifyId(`${displayCuisine}-${displayLocation}-no-local-api-matches`, 'no-local-api-matches'),
      name,
      cuisine: displayCuisine,
      area: displayLocation,
      availability: 'No verified availability',
      note: 'The local SF restaurant dataset has no matching candidates for this search yet. Refine the search or add rows to the dataset.',
    },
  ][0];
}

function normalizeExplicitRestaurantLocation(location: string | undefined) {
  if (!location || isMissingRestaurantLocation(location)) {
    return undefined;
  }

  const normalized = normalizeForSearch(location);
  if (!normalized || normalized === 'sf' || normalized === 'san francisco') {
    return undefined;
  }

  return normalized;
}

function restaurantMatchesLocation(
  restaurant: RestaurantUiIntent['restaurants'][number],
  normalizedLocation: string,
) {
  return [restaurant.area, restaurant.name].some((value) => {
    const normalized = normalizeForSearch(value);
    return normalized.includes(normalizedLocation) || normalizedLocation.includes(normalized);
  });
}

function normalizeGenericIntentText({
  experiment,
  intent,
}: {
  experiment: Experiment;
  intent: Record<string, unknown>;
}) {
  const next = { ...intent };
  const label = getExperimentLabel(experiment);
  const title = readString(next.title);
  const summary = readString(next.summary);

  if (title && hasInternalDisplaySyntax(title)) {
    next.title = `${label} plan`;
  }

  if (summary && hasInternalDisplaySyntax(summary)) {
    next.summary = `Generated ${label.toLowerCase()} surface with governed A2UI actions.`;
  }

  return next;
}

function normalizeRestaurantIntentForDisplay({
  promptText,
  intent,
  actionContext,
}: {
  promptText: string;
  intent: Record<string, unknown>;
  actionContext?: Record<string, unknown>;
}) {
  const next = { ...intent };
  const actionName = readActionName(actionContext);
  const bookingContext = readRecord(actionContext?.booking);
  const actionLocation = readString(bookingContext?.location);
  const partySize = readNumber(next.partySize) ?? 2;
  const dateTime = readString(next.dateTime) ?? 'the requested time';
  const cuisine = titleCase(readString(next.cuisine) ?? 'Restaurant');
  const promptLocation = extractRestaurantLocation(promptText, cuisine);
  const rawLocation = readString(next.location);
  const hasAuthoritativeActionLocation = Boolean(actionLocation);
  const missingLocation = isMissingRestaurantLocation(rawLocation) && !hasAuthoritativeActionLocation;
  const location =
    actionLocation ??
    promptLocation ??
    (missingLocation ? 'Location needed' : rawLocation ?? 'Location needed');
  const locationMissingAfterPrompt = isMissingRestaurantLocation(location) && !hasAuthoritativeActionLocation;
  const displayLocation = locationMissingAfterPrompt ? 'a location' : location;

  next.cuisine = cuisine;
  next.location = location;

  if (actionName === 'confirm-reservation') {
    next.title = 'Reservation confirmation ready';
    next.summary = `Generated reservation state is ready for ${partySize} at ${dateTime} near ${displayLocation}. No external reservation system has been changed.`;
    next.restaurants = normalizeRestaurantOptions({
      restaurants: readArray(next.restaurants),
      cuisine,
      location,
      mode: 'confirmation',
    });
    return next;
  }

  if (locationMissingAfterPrompt) {
    next.title = 'Restaurant options need a location';
    next.summary = 'Add a neighborhood or city before comparing generated restaurant options.';
    next.restaurants = [
      {
        id: 'location-needed',
        name: 'Location needed',
        cuisine,
        area: 'Add a neighborhood or city',
        availability: 'waiting',
        note: 'Add a location before comparing restaurant options.',
      },
    ];
    return next;
  }

  const title = readString(next.title);
  const summary = readString(next.summary);
  const titleConflictsWithContext = title
    ? restaurantTextConflictsWithContext(title, { cuisine, location: displayLocation })
    : false;
  const summaryConflictsWithContext = summary
    ? restaurantTextConflictsWithContext(summary, { cuisine, location: displayLocation })
    : false;
  if (!title || hasInternalDisplaySyntax(title) || titleConflictsWithContext) {
    next.title = `${cuisine} dinner near ${displayLocation}`;
  }
  if (
    !summary ||
    hasInternalDisplaySyntax(summary) ||
    summaryConflictsWithContext ||
    (hasAuthoritativeActionLocation && !restaurantTextMentionsLocation(summary, displayLocation))
  ) {
    next.summary = `Book a table for ${partySize} at ${dateTime} near ${displayLocation}.`;
  }

  next.restaurants = normalizeRestaurantOptions({
    restaurants: readArray(next.restaurants),
    cuisine,
    location,
    mode: 'search',
  });
  return next;
}

function restaurantTextConflictsWithContext(
  text: string,
  {
    cuisine,
    location,
  }: {
    cuisine: string;
    location: string;
  },
) {
  const normalizedText = text.toLowerCase();
  const requestedCuisine = cuisine.toLowerCase();
  const knownCuisineTerms = [
    'californian',
    'chinese',
    'french',
    'indian',
    'italian',
    'japanese',
    'mediterranean',
    'mexican',
    'thai',
    'vietnamese',
  ];

  const conflictsWithCuisine = knownCuisineTerms.some(
    (term) => term !== requestedCuisine && normalizedText.includes(term),
  );
  if (conflictsWithCuisine) {
    return true;
  }

  const normalizedLocation = normalizeForSearch(location);
  const knownLocationTerms = [
    'castro',
    'hayes valley',
    'inner richmond',
    'inner sunset',
    'lower pacific heights',
    'mission district',
    'nob hill',
    'north beach',
    'presidio heights',
    'soma',
  ];
  return knownLocationTerms.some(
    (term) => term !== normalizedLocation && normalizedText.includes(term),
  );
}

function restaurantTextMentionsLocation(text: string, location: string) {
  const normalizedLocation = normalizeForSearch(location);
  if (!normalizedLocation || normalizedLocation === 'a location') {
    return true;
  }

  return normalizeForSearch(text).includes(normalizedLocation);
}

function normalizeRestaurantOptions({
  restaurants,
  cuisine,
  location,
  mode,
}: {
  restaurants: Array<Record<string, unknown>>;
  cuisine: string;
  location: string;
  mode: 'search' | 'confirmation';
}) {
  const safeRestaurants = restaurants.length > 0
    ? restaurants
    : [
        {
          id: 'generated-option',
          name: `${cuisine} option`,
          cuisine,
          area: location,
          availability: 'pending',
          note: 'Generated restaurant option.',
        },
      ];

  return safeRestaurants.map((restaurant, index) => {
    const id = readString(restaurant.id) ?? `generated-option-${index + 1}`;
    const name = readString(restaurant.name);
    return {
      ...restaurant,
      id: slugifyId(id, `generated-option-${index + 1}`),
      name: name && !hasInternalDisplaySyntax(name) ? name : `${cuisine} option ${index + 1}`,
      cuisine: titleCase(readString(restaurant.cuisine) ?? cuisine),
      area: readString(restaurant.area) && !isMissingRestaurantLocation(readString(restaurant.area))
        ? readString(restaurant.area)
        : location,
      availability:
        mode === 'confirmation'
          ? 'confirmation ready'
          : readString(restaurant.availability) ?? 'pending',
      note:
        mode === 'confirmation'
          ? 'Confirmation is ready in this generated UI state; no external reservation system has been changed.'
          : readString(restaurant.note) ?? 'Generated option; confirm details before taking action.',
    };
  });
}

function createGenerationWarnings({
  ajkitMcpEnabled,
  experiment,
  profileResponse,
  generated,
  profileRepair,
  latencyTarget,
}: {
  ajkitMcpEnabled: boolean;
  experiment: Experiment;
  profileResponse: Awaited<ReturnType<typeof loadGenerationProfile>> | null;
  generated: GeneratedSurface;
  profileRepair?: ProfileRepair;
  latencyTarget?: LatencyTarget;
}) {
  const warnings: string[] = [];

  if (!ajkitMcpEnabled) {
    warnings.push('AJKit MCP is disabled; this is baseline mode without live profile governance.');
  }

  if (profileResponse?.metadata.transport === 'stdio-fallback') {
    warnings.push('AJKit profile used stdio fallback. Start the loopback MCP server for the intended proof path.');
  }

  if (generated.experienceDirectiveMetadata?.transport === 'stdio-fallback') {
    warnings.push('AJKit directive used stdio fallback. Start the loopback MCP server for lower-latency governed generation.');
  }

  if (generated.experienceDirectiveMetadata?.transport === 'validated-neutral-fallback') {
    const reason = generated.experienceDirectiveMetadata.fallbackReason;
    warnings.push(`directive-fallback: AJKit directive fell back to a validated neutral profile${reason ? `: ${reason}` : '.'}`);
  } else if (generated.experienceDirective?.provenance.model_provider === 'fallback') {
    const reason = generated.experienceDirectiveMetadata?.fallbackReason;
    warnings.push(`directive-fallback: AJKit directive returned fallback guidance${reason ? `: ${reason}` : '.'}`);
  }

  if (profileRepair?.status === 'passed') {
    warnings.push('Generated intent required AJKit profile repair before rendering.');
  }

  if (experiment === 'travel' && ajkitMcpEnabled && latencyTarget?.status === 'warn') {
    warnings.push(
      `latency-warning: Travel governed generation took ${latencyTarget.actualMs}ms, above the ${latencyTarget.targetMs}ms warm target.`,
    );
  }

  return warnings;
}

function createStylePreviewWarnings({
  profileResponse,
  experienceDirective,
  experienceDirectiveMetadata,
}: {
  profileResponse: Awaited<ReturnType<typeof loadGenerationProfile>> | null;
  experienceDirective?: A2uiExperienceDirective;
  experienceDirectiveMetadata?: ExperienceDirectiveApiResponse['metadata'];
}) {
  const warnings: string[] = [];

  if (profileResponse?.metadata.transport === 'stdio-fallback') {
    warnings.push('AJKit style preview used stdio fallback. Start the loopback MCP server for the intended proof path.');
  }

  if (experienceDirectiveMetadata?.transport === 'stdio-fallback') {
    warnings.push('AJKit style preview directive used stdio fallback. Start the loopback MCP server for lower-latency token preview.');
  }

  if (experienceDirectiveMetadata?.transport === 'validated-neutral-fallback') {
    const reason = experienceDirectiveMetadata.fallbackReason;
    warnings.push(`style-preview-fallback: AJKit style preview fell back to validated neutral tokens${reason ? `: ${reason}` : '.'}`);
  } else if (experienceDirective?.provenance.model_provider === 'fallback') {
    const reason = experienceDirectiveMetadata?.fallbackReason;
    warnings.push(`style-preview-fallback: AJKit style preview returned fallback tokens${reason ? `: ${reason}` : '.'}`);
  }

  return warnings;
}

function createLatencyTarget(
  experiment: Experiment,
  ajkitMcpEnabled: boolean,
  actualMs: number,
): LatencyTarget | undefined {
  if (experiment !== 'travel' || !ajkitMcpEnabled) {
    return undefined;
  }

  const targetMs = readTravelLatencyTargetMs();
  return {
    targetMs,
    actualMs,
    status: actualMs <= targetMs ? 'pass' : 'warn',
  };
}

function readTravelLatencyTargetMs() {
  const parsed = Number(process.env.A2UI_TRAVEL_LATENCY_TARGET_MS ?? 15_000);
  return Number.isFinite(parsed) && parsed > 0 ? Math.floor(parsed) : 15_000;
}

function extractAuthorityPacket(generated: GeneratedSurface): A2uiAuthorityPacket | undefined {
  const packet = generated.experienceDirective?.provenance.authority_packet;
  return readAuthorityPacket(packet) ? packet : undefined;
}

function extractAuthorityPacketFromDirective(directive?: A2uiExperienceDirective): A2uiAuthorityPacket | undefined {
  const packet = directive?.provenance.authority_packet;
  return readAuthorityPacket(packet) ? packet : undefined;
}

function readAuthorityPacket(value: unknown): value is A2uiAuthorityPacket {
  return readRecord(value)?.kind === 'a2ui_authority_packet';
}

function getExperimentLabel(experiment: Experiment) {
  return getExperimentLabelMap()[experiment] ?? experiment;
}

function getExperimentLabelMap(): Record<Experiment, string> {
  return {
    restaurant: 'Restaurant',
    travel: 'Travel',
    'candidate-review': 'Candidate review',
    'issue-triage': 'Issue triage',
    'event-ops': 'Event operations',
    'lesson-plan': 'Lesson plan',
    'home-project': 'Home project',
  };
}

function readActionName(actionContext?: Record<string, unknown>) {
  const action = readRecord(actionContext?.__a2uiAction);
  return readString(action?.name);
}

function hasInternalDisplaySyntax(value: string) {
  const trimmed = value.trim();
  return (
    /^[a-z0-9]+(?:[-_][a-z0-9]+)+$/.test(trimmed) ||
    /^[a-z]+_[a-z0-9_]+$/.test(trimmed) ||
    /^(confirm-reservation|refine-search|restaurant-booking|book_table)$/i.test(trimmed)
  );
}

function isMissingRestaurantLocation(value: string | undefined) {
  if (!value) {
    return true;
  }

  return /\b(location needed|near user|near the user|user location|implicit|assumed|current location)\b/i.test(value);
}

function extractRestaurantLocation(promptText: string, cuisine: string) {
  const match = promptText.match(/\b(?:near|around|in)\s+([a-z][a-z\s'-]{1,60}?)(?=\s+(?:for|with|at|on|tomorrow|tonight|food|cuisine)\b|[,.]|$)/i);
  const raw = match?.[1]?.trim().replace(/\s+/g, ' ');
  if (!raw || raw.length < 2) {
    return undefined;
  }

  const lower = raw.toLowerCase();
  const cuisineLower = cuisine.toLowerCase();
  if (
    lower === cuisineLower ||
    lower === `${cuisineLower} food` ||
    /\b(italian|japanese|mexican|thai|indian|chinese|french|spanish|korean|pizza|sushi)\b/i.test(raw)
  ) {
    return undefined;
  }

  return titleCase(raw);
}

function titleCase(value: string) {
  return value
    .trim()
    .replace(/\s+/g, ' ')
    .split(' ')
    .map((part) =>
      part.length <= 2 && part === part.toLowerCase()
        ? part
        : `${part.charAt(0).toUpperCase()}${part.slice(1)}`,
    )
    .join(' ');
}

function slugifyId(value: string, fallback: string) {
  const slug = value
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
  return slug || fallback;
}

function normalizeForSearch(value: string) {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function validateGeneratedSurface(
  generated: GeneratedSurface,
  profile: A2uiGenerationProfile,
): ProfileValidationResult {
  const result = {
    intent: validateIntentAgainstProfile(generated.intent as Record<string, unknown>, profile),
    messages: validateMessagesAgainstProfile(generated.a2uiMessages, profile),
  };
  return applyExperienceDirectiveValidation(generated, result);
}

function applyExperienceDirectiveValidation(
  generated: GeneratedSurface,
  validation: ProfileValidationResult,
): ProfileValidationResult {
  const directive = generated.experienceDirective;
  if (!directive) {
    return validation;
  }

  const approvedComponents = new Set(directive.constraints.approved_components);
  const approvedActions = new Set(directive.constraints.approved_actions);
  const issues = [...validation.messages.issues];

  for (const component of collectGeneratedComponents(generated.a2uiMessages)) {
    if (component.component && approvedComponents.size > 0 && !approvedComponents.has(component.component)) {
      issues.push({
        code: 'directive_unapproved_component',
        severity: 'fail',
        message: `A2UI component ${component.component} is not approved by the AJKit experience directive.`,
      });
    }
    if (component.actionId && approvedActions.size > 0 && !approvedActions.has(component.actionId)) {
      issues.push({
        code: 'directive_unapproved_action',
        severity: 'fail',
        message: `A2UI action ${component.actionId} is not approved by the AJKit experience directive.`,
      });
    }
  }

  return {
    ...validation,
    messages: {
      ...validation.messages,
      status: issues.some((issue) => issue.severity === 'fail') ? 'fail' : validation.messages.status,
      issues,
    },
  };
}

function collectGeneratedComponents(messages: Record<string, unknown>[]) {
  return messages.flatMap((message) => {
    const updateComponents = (message.updateComponents ?? {}) as {
      components?: Array<Record<string, unknown>>;
    };
    return (updateComponents.components ?? []).map((component) => {
      const action = component.action as { event?: { name?: unknown } } | undefined;
      return {
        component: typeof component.component === 'string' ? component.component : undefined,
        actionId: typeof action?.event?.name === 'string' ? action.event.name : undefined,
      };
    });
  });
}

function validationPassed(validation: ProfileValidationResult | undefined): validation is ProfileValidationResult {
  return validation?.intent.status === 'pass' && validation.messages.status === 'pass';
}

function countValidationIssues(validation: ProfileValidationResult | undefined, schemaError?: ZodError) {
  if (schemaError) {
    const flattened = schemaError.flatten();
    return flattened.formErrors.length + Object.keys(flattened.fieldErrors).length;
  }

  return (validation?.intent.issues.length ?? 0) + (validation?.messages.issues.length ?? 0);
}

function formatValidationIssues(validation: ProfileValidationResult | undefined, schemaError?: ZodError) {
  if (schemaError) {
    return formatJson(schemaError.flatten());
  }

  if (!validation) {
    return 'No profile validation was produced.';
  }

  return formatJson({
    intent: validation.intent.issues,
    messages: validation.messages.issues,
  });
}

function buildProfileRepairPrompt({
  originalPrompt,
  experiment,
  profile,
  invalidIntent,
  validation,
  schemaError,
}: {
  originalPrompt: string;
  experiment: Experiment;
  profile: A2uiGenerationProfile;
  invalidIntent?: unknown;
  validation?: ProfileValidationResult;
  schemaError?: ZodError;
}) {
  return [
    `Repair the existing ${experiment} UI intent so it passes the AJKit generation profile.`,
    'Return only schema-valid JSON for the same product surface.',
    'Do not claim external side effects happened.',
    `Allowed action IDs: ${profile.action_rules.allowed_event_ids.join(', ')}.`,
    `Required sections: ${profile.layout_rules.required_sections.join(', ')}.`,
    `Required data paths: ${profile.data_rules.required_data_paths.join(', ')}.`,
    `Required action context paths: ${profile.action_rules.required_context_paths.join(', ')}.`,
    '',
    'Original prompt:',
    originalPrompt,
    '',
    'Validation issues to fix:',
    formatValidationIssues(validation, schemaError),
    '',
    'Previous invalid intent JSON:',
    formatJson(invalidIntent),
  ].join('\n');
}

function buildProfileSchemaRepairPrompt({
  originalPrompt,
  experiment,
  profile,
  invalidIntent,
  validation,
  schemaError,
  previousRepairSchemaError,
}: {
  originalPrompt: string;
  experiment: Experiment;
  profile: A2uiGenerationProfile;
  invalidIntent?: unknown;
  validation?: ProfileValidationResult;
  schemaError?: ZodError;
  previousRepairSchemaError: ZodError;
}) {
  return [
    buildProfileRepairPrompt({
      originalPrompt,
      experiment,
      profile,
      invalidIntent,
      validation,
      schemaError,
    }),
    '',
    'The previous AJKit profile repair attempt returned schema-invalid JSON.',
    'This is the final schema repair attempt.',
    'Return one complete JSON object that satisfies the product intent schema exactly.',
    'Do not omit required fields. Do not add fields outside the schema. Do not return Markdown or prose.',
    '',
    'Previous repair schema errors:',
    formatJson(previousRepairSchemaError.flatten()),
  ].join('\n');
}

function createDirectiveFeatureIntent({
  experiment,
  promptText,
  actionContext,
}: {
  experiment: Experiment;
  promptText: string;
  actionContext?: Record<string, unknown>;
}) {
  if (!actionContext) {
    return promptText;
  }

  const actionContextSummary = summarizeActionContext(actionContext);
  return [
    `Continue the ${experiment} surface after the recorded user action using the authoritative typed intent and action context packet.`,
    actionContextSummary.length > 0
      ? `Authoritative edited context: ${actionContextSummary.join('; ')}.`
      : null,
  ].filter((line): line is string => Boolean(line)).join(' ');
}

function createStylePreviewFeatureIntent(experiment: Experiment) {
  const label = getExperimentLabel(experiment);
  return [
    `Preview AJKit style tokens for the idle ${label} A2UI surface before generation.`,
    'Do not create product content, actions, bookings, records, or external side effects.',
    'Return only governed visual and experience direction for the approved A2UI runtime.',
  ].join(' ');
}

function createDirectiveIntentContext(experiment: Experiment, intent: unknown) {
  const record = readRecord(intent);
  if (!record) {
    return intent;
  }

  switch (experiment) {
    case 'restaurant':
      return {
        ...pickRecord(record, ['title', 'summary', 'partySize', 'dateTime', 'cuisine', 'location', 'primaryActions']),
        restaurants: readArray(record.restaurants).map((item) =>
          pickRecord(item, ['id', 'name', 'cuisine', 'area', 'availability', 'note']),
        ),
      };
    case 'travel':
      return {
        ...pickRecord(record, ['title', 'summary', 'destination', 'dates', 'travelers', 'budget', 'pace', 'lodging', 'logistics', 'primaryActions']),
        dailyPlans: readArray(record.dailyPlans).map((day) => ({
          ...pickRecord(day, ['id', 'title', 'theme']),
          activities: readArray(day.activities).map((activity) =>
            pickRecord(activity, ['id', 'timeOfDay', 'title', 'location', 'duration', 'note']),
          ),
        })),
      };
    case 'candidate-review':
      return {
        ...pickRecord(record, ['title', 'role', 'reviewCriteria', 'primaryActions']),
        candidates: readArray(record.candidates).map((candidate) =>
          pickRecord(candidate, ['id', 'name', 'currentRole', 'experience', 'summary', 'recommendation']),
        ),
      };
    case 'issue-triage':
      return {
        ...pickRecord(record, ['title', 'summary', 'triage', 'triageCriteria', 'primaryActions']),
        issues: readArray(record.issues).map((issue) =>
          pickRecord(issue, ['id', 'title', 'severity', 'area', 'customerImpact', 'summary', 'recommendation', 'ownerSuggestion']),
        ),
      };
    case 'event-ops':
      return {
        ...pickRecord(record, ['title', 'summary', 'event', 'readinessCriteria', 'primaryActions']),
        runbookItems: readArray(record.runbookItems).map((item) =>
          pickRecord(item, ['id', 'title', 'phase', 'owner', 'riskLevel', 'timing', 'summary', 'dayOfAdjustment']),
        ),
      };
    case 'lesson-plan':
      return {
        ...pickRecord(record, ['title', 'summary', 'classContext', 'successCriteria', 'primaryActions']),
        activities: readArray(record.activities).map((activity) =>
          pickRecord(activity, ['id', 'title', 'mode', 'duration', 'summary', 'accessibilitySupports', 'assessmentSignal']),
        ),
      };
    case 'home-project':
      return {
        ...pickRecord(record, ['title', 'summary', 'project', 'planningCriteria', 'primaryActions']),
        tasks: readArray(record.tasks).map((task) =>
          pickRecord(task, ['id', 'title', 'phase', 'priority', 'estimatedTime', 'summary', 'materials', 'risks', 'nextStep']),
        ),
      };
    default:
      return record;
  }
}

function createDirectiveActionContext(experiment: Experiment, actionContext: Record<string, unknown>) {
  switch (experiment) {
    case 'restaurant':
      return {
        ...pickRecord(actionContext, ['booking']),
        restaurants: readArray(actionContext.restaurants).map((item) =>
          pickRecord(item, ['id', 'name', 'cuisine', 'area', 'availability', 'note']),
        ),
      };
    case 'travel':
      return {
        ...pickRecord(actionContext, ['trip']),
        days: readArray(actionContext.days).map((day) => ({
          ...pickRecord(day, ['id', 'title', 'theme']),
          activities: readArray(day.activities).map((activity) =>
            pickRecord(activity, ['id', 'timeOfDay', 'title', 'location', 'duration', 'note']),
          ),
        })),
      };
    case 'candidate-review':
      return {
        ...pickRecord(actionContext, ['role']),
        candidates: readArray(actionContext.candidates).map((candidate) =>
          pickRecord(candidate, ['id', 'name', 'currentRole', 'experience', 'summary', 'recommendation']),
        ),
      };
    case 'issue-triage':
      return {
        ...pickRecord(actionContext, ['triage']),
        issues: readArray(actionContext.issues).map((issue) =>
          pickRecord(issue, ['id', 'title', 'severity', 'area', 'customerImpact', 'summary', 'recommendation', 'ownerSuggestion']),
        ),
      };
    case 'event-ops':
    case 'lesson-plan':
    case 'home-project':
      return {
        ...pickRecord(actionContext, ['context']),
        items: readArray(actionContext.items).map((item) =>
          pickRecord(item, ['id', 'title', 'phase', 'mode', 'priority', 'owner', 'riskLevel', 'timing', 'duration', 'summary', 'dayOfAdjustment', 'nextStep']),
        ),
      };
    default:
      return actionContext;
  }
}

function createDirectiveEnvironment({
  actionContext,
  continuationCoherence,
}: {
  actionContext?: Record<string, unknown>;
  continuationCoherence?: A2uiContinuationCoherenceMetadata;
}) {
  return {
    interaction: actionContext ? 'continuation' : 'initial',
    renderer: 'a2ui-react-v0.9',
    ...(actionContext
      ? {
          actionContextAuthority: 'authoritative-user-runtime-context',
          actionContextSummary: summarizeActionContext(actionContext),
        }
      : {}),
    ...(continuationCoherence
      ? {
          continuationCoherence: continuationCoherence.status,
          continuationRepairAttempts: continuationCoherence.repairAttempts,
        }
      : {}),
  };
}

function summarizeActionContext(actionContext: Record<string, unknown>) {
  const entries: string[] = [];
  collectScalarContextEntries(actionContext, [], entries);
  return entries.slice(0, 18);
}

function collectScalarContextEntries(value: unknown, pathSegments: string[], entries: string[]) {
  if (entries.length >= 18) {
    return;
  }

  if (Array.isArray(value)) {
    value.slice(0, 4).forEach((item, index) => {
      collectScalarContextEntries(item, [...pathSegments, String(index)], entries);
    });
    return;
  }

  if (typeof value === 'object' && value !== null) {
    for (const [key, nested] of Object.entries(value as Record<string, unknown>)) {
      collectScalarContextEntries(nested, [...pathSegments, key], entries);
    }
    return;
  }

  if (
    (typeof value === 'string' && value.trim().length > 0) ||
    typeof value === 'number' ||
    typeof value === 'boolean'
  ) {
    entries.push(`${pathSegments.join('.') || '<root>'}=${String(value).slice(0, 80)}`);
  }
}

function pickRecord(record: Record<string, unknown>, keys: string[]) {
  const picked: Record<string, unknown> = {};
  for (const key of keys) {
    if (record[key] !== undefined) {
      picked[key] = record[key];
    }
  }
  return picked;
}

function readString(value: unknown) {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined;
}

function readNumber(value: unknown) {
  if (typeof value === 'number' && Number.isFinite(value)) {
    return value;
  }

  if (typeof value !== 'string' || value.trim().length === 0) {
    return undefined;
  }

  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : undefined;
}

function readArray(value: unknown): Array<Record<string, unknown>> {
  return Array.isArray(value)
    ? value.filter((item): item is Record<string, unknown> => Boolean(readRecord(item)))
    : [];
}

function readRecord(value: unknown): Record<string, unknown> | undefined {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown>
    : undefined;
}

function createGeneratedIntentCacheKey({
  experiment,
  promptText,
  generationOptions,
}: {
  experiment: Experiment;
  promptText: string;
  generationOptions: GenerationOptions;
}) {
  return stableStringify({
    experiment,
    promptText,
    llmProvider: generationOptions.llmProvider,
    codexModel: generationOptions.codexModel,
    lmStudioModel: generationOptions.lmStudioModel,
    codexReasoningEffort: generationOptions.codexReasoningEffort,
    lmStudioReasoningEffort: generationOptions.lmStudioReasoningEffort,
    profileId: generationOptions.generationProfile?.profile_id,
    profileFeatureIntent: generationOptions.generationProfile?.feature_intent,
  });
}

function shouldCacheGeneratedIntents() {
  return process.env.A2UI_LOCAL_INTENT_CACHE === '1';
}

function restaurantDataApiBaseUrl() {
  const value = process.env.A2UI_DATA_API_BASE_URL?.trim();
  return value && value.length > 0 ? value : undefined;
}

function cloneJson<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

function stableStringify(value: unknown): string {
  if (Array.isArray(value)) {
    return `[${value.map((item) => stableStringify(item)).join(',')}]`;
  }

  if (readRecord(value)) {
    const record = value as Record<string, unknown>;
    return `{${Object.keys(record)
      .sort()
      .filter((key) => record[key] !== undefined)
      .map((key) => `${JSON.stringify(key)}:${stableStringify(record[key])}`)
      .join(',')}}`;
  }

  return JSON.stringify(value);
}

export function createApp(deps: ServerDeps = {
  assertLlmProviderReady,
  generateRestaurantIntent,
  generateTravelIntent,
  generateCandidateReviewIntent,
  generateIssueTriageIntent,
  generateEventOpsIntent,
  generateLessonPlanIntent,
  generateHomeProjectIntent,
  loadGenerationProfile,
  resolveExperienceDirective,
  resolveVisualDirective,
  listCodexModels,
  listLmStudioModelEntries,
  defaultLlmProvider,
  codexModel,
  lmStudioModel,
  codexReasoningEffort,
  lmStudioReasoningEffort,
}) {
  const app = express();

  app.use(express.json({ limit: '64kb' }));

  app.get('/restaurants', (request, response) => {
    try {
      const city = parseRestaurantDatasetCity(parseQueryString(request.query.city, 'SF'));
      response.json(createRestaurantDatasetSourceResponse(city));
    } catch (error) {
      response.status(400).json({ error: (error as Error).message });
    }
  });

  async function generateSurfaceIntent({
    experiment,
    promptText,
    generationOptions,
  }: {
    experiment: Experiment;
    promptText: string;
    generationOptions: GenerationOptions;
  }) {
    const cacheKey = createGeneratedIntentCacheKey({ experiment, promptText, generationOptions });
    const cached = shouldCacheGeneratedIntents() ? generatedIntentCache.get(cacheKey) : undefined;
    if (cached) {
      return cloneJson(cached);
    }

    let generatedIntent: unknown;
    if (experiment === 'travel') {
      generatedIntent = await deps.generateTravelIntent(promptText, generationOptions);
    } else if (experiment === 'candidate-review') {
      generatedIntent = await deps.generateCandidateReviewIntent(promptText, generationOptions);
    } else if (experiment === 'issue-triage') {
      generatedIntent = await deps.generateIssueTriageIntent(promptText, generationOptions);
    } else if (experiment === 'event-ops') {
      generatedIntent = await deps.generateEventOpsIntent(promptText, generationOptions);
    } else if (experiment === 'lesson-plan') {
      generatedIntent = await deps.generateLessonPlanIntent(promptText, generationOptions);
    } else if (experiment === 'home-project') {
      generatedIntent = await deps.generateHomeProjectIntent(promptText, generationOptions);
    } else {
      generatedIntent = await deps.generateRestaurantIntent(promptText, generationOptions);
    }

    if (shouldCacheGeneratedIntents()) {
      generatedIntentCache.set(cacheKey, cloneJson(generatedIntent));
    }

    return generatedIntent;
  }

  async function prepareIntentForCompilation({
    experiment,
    promptText,
    rawIntent,
    profileResponse,
    actionContext,
    restaurantDataset,
    generationOptions,
  }: {
    experiment: Experiment;
    promptText: string;
    rawIntent: unknown;
    profileResponse: Awaited<ReturnType<typeof loadGenerationProfile>> | null;
    actionContext?: Record<string, unknown>;
    restaurantDataset?: RestaurantDatasetReady;
    generationOptions: GenerationOptions;
  }): Promise<PreparedIntentForCompilation> {
    const currentIntent = applyActionContextToIntent({
      experiment,
      intent: rawIntent,
      actionContext,
    });
    const dataIntent = overlayRestaurantDatasetOnIntent({
      experiment,
      intent: currentIntent,
      restaurantDataset,
    });
    const displayIntent = normalizeProductIntentForDisplay({
      experiment,
      promptText,
      intent: dataIntent,
      actionContext,
    });
    const coherenceIssues = findA2uiContinuationCoherenceIssues({
      experiment,
      intent: displayIntent,
      actionContext,
    });

    if (coherenceIssues.length === 0) {
      return {
        intent: normalizeProductActionAffordances({
          experiment,
          intent: displayIntent,
          profile: profileResponse?.profile ?? null,
        }),
        restaurantDataset,
        ...(actionContext
          ? {
              continuationCoherence: {
                status: 'coherent',
                issues: [],
                repairAttempts: 0,
                suppressedPaths: [],
              },
            }
          : {}),
      };
    }

    const allowedActionIds = profileResponse?.profile.action_rules.allowed_event_ids ?? Object.keys(getA2uiSurfaceActionLabels(experiment));
    const firstRepairPrompt = buildA2uiContinuationCoherencePrompt({
      experiment,
      originalPrompt: promptText,
      intent: currentIntent,
      actionContext,
      issues: coherenceIssues,
      allowedActionIds,
    });
    const firstRepair = await attemptContinuationCoherenceRepair({
      experiment,
      repairPrompt: firstRepairPrompt,
      actionContext,
      restaurantDataset,
      generationOptions,
    });

    if (firstRepair.intent && firstRepair.issues.length === 0) {
      const firstRepairDataIntent = overlayRestaurantDatasetOnIntent({
        experiment,
        intent: firstRepair.intent,
        restaurantDataset,
      });
      const firstRepairDisplayIntent = normalizeProductIntentForDisplay({
        experiment,
        promptText,
        intent: firstRepairDataIntent,
        actionContext,
      });
      return {
        intent: normalizeProductActionAffordances({
          experiment,
          intent: firstRepairDisplayIntent,
          profile: profileResponse?.profile ?? null,
        }),
        restaurantDataset,
        continuationCoherence: {
          status: 'repaired',
          issues: coherenceIssues,
          repairAttempts: 1,
          suppressedPaths: [],
        },
      };
    }

    const secondRepairBaseIntent = firstRepair.intent ?? displayIntent;
    const secondRepairIssues = firstRepair.intent ? firstRepair.issues : coherenceIssues;
    const secondRepairPrompt = buildA2uiRepeatedEntityRepairPrompt({
      experiment,
      intent: secondRepairBaseIntent,
      actionContext,
      issues: secondRepairIssues,
      allowedActionIds,
    });
    const secondRepair = await attemptContinuationCoherenceRepair({
      experiment,
      repairPrompt: secondRepairPrompt,
      actionContext,
      restaurantDataset,
      generationOptions,
    });

    if (secondRepair.intent && secondRepair.issues.length === 0) {
      const secondRepairDataIntent = overlayRestaurantDatasetOnIntent({
        experiment,
        intent: secondRepair.intent,
        restaurantDataset,
      });
      const secondRepairDisplayIntent = normalizeProductIntentForDisplay({
        experiment,
        promptText,
        intent: secondRepairDataIntent,
        actionContext,
      });
      return {
        intent: normalizeProductActionAffordances({
          experiment,
          intent: secondRepairDisplayIntent,
          profile: profileResponse?.profile ?? null,
        }),
        restaurantDataset,
        continuationCoherence: {
          status: 'repaired',
          issues: coherenceIssues,
          repairAttempts: 2,
          suppressedPaths: [],
        },
      };
    }

    const remainingIssues = secondRepair.intent
      ? secondRepair.issues
      : firstRepair.intent
        ? firstRepair.issues
        : coherenceIssues;
    const recoveryActionContext = createA2uiContinuationRecoveryActionContext({ experiment, actionContext });

    return {
      intent: buildA2uiContinuationRecoveryIntent({ experiment, actionContext }),
      restaurantDataset,
      actionContextForCompilation: recoveryActionContext,
      continuationCoherence: {
        status: 'recovered-redacted',
        issues: remainingIssues,
        repairAttempts: 2,
        suppressedPaths: getA2uiContinuationSuppressedPaths(remainingIssues),
        userMessage: a2uiContinuationRecoveryUserMessage,
      },
      compileMessages: (compilerOptions) => compileA2uiContinuationRecoverySurface({
        experiment,
        actionContext,
        issues: remainingIssues,
        allowedActionIds,
        options: compilerOptions,
      }),
    };
  }

  async function attemptContinuationCoherenceRepair({
    experiment,
    repairPrompt,
    actionContext,
    restaurantDataset,
    generationOptions,
  }: {
    experiment: Experiment;
    repairPrompt: string;
    actionContext?: Record<string, unknown>;
    restaurantDataset?: RestaurantDatasetReady;
    generationOptions: GenerationOptions;
  }): Promise<{ intent?: unknown; issues: A2uiContinuationCoherenceIssue[]; error?: string }> {
    try {
      const rawRepairedIntent = await generateSurfaceIntent({
        experiment,
        promptText: repairPrompt,
        generationOptions,
      });
      const repairedIntent = applyActionContextToIntent({
        experiment,
        intent: rawRepairedIntent,
        actionContext,
      });
      const dataIntent = overlayRestaurantDatasetOnIntent({
        experiment,
        intent: repairedIntent,
        restaurantDataset,
      });
      const issues = findA2uiContinuationCoherenceIssues({
        experiment,
        intent: dataIntent,
        actionContext,
      });

      return { intent: dataIntent, issues };
    } catch (error) {
      return { issues: [], error: (error as Error).message };
    }
  }

  function compileSurfaceIntent({
    experiment,
    intent,
    compilerOptions,
  }: {
    experiment: Experiment;
    intent: unknown;
    compilerOptions: A2uiCompilerOptions;
  }) {
    if (experiment === 'travel') {
      return compileTravelIntentToA2ui(intent as TravelUiIntent, compilerOptions);
    }

    if (experiment === 'candidate-review') {
      return compileCandidateReviewIntentToA2ui(intent as CandidateReviewUiIntent, compilerOptions);
    }

    if (experiment === 'issue-triage') {
      return compileIssueTriageIntentToA2ui(intent as IssueTriageUiIntent, compilerOptions);
    }

    if (experiment === 'event-ops') {
      return compileEventOpsIntentToA2ui(intent as EventOpsUiIntent, compilerOptions);
    }

    if (experiment === 'lesson-plan') {
      return compileLessonPlanIntentToA2ui(intent as LessonPlanUiIntent, compilerOptions);
    }

    if (experiment === 'home-project') {
      return compileHomeProjectIntentToA2ui(intent as HomeProjectUiIntent, compilerOptions);
    }

    return compileRestaurantIntentToA2ui(intent as RestaurantUiIntent, compilerOptions);
  }

  async function compileGeneratedSurface({
    experiment,
    promptText,
    intent,
    profileResponse,
    actionContext,
    continuationCoherence,
    restaurantDataset,
    compileMessages,
    generationOptions,
    measureStage,
    measureSyncStage,
    stagePrefix = '',
  }: {
    experiment: Experiment;
    promptText: string;
    intent: unknown;
    profileResponse: Awaited<ReturnType<typeof loadGenerationProfile>> | null;
    actionContext?: Record<string, unknown>;
    continuationCoherence?: A2uiContinuationCoherenceMetadata;
    restaurantDataset?: RestaurantDatasetReady;
    compileMessages?: (compilerOptions: A2uiCompilerOptions) => Record<string, unknown>[];
    generationOptions: GenerationOptions;
    measureStage?: MeasureStage;
    measureSyncStage?: MeasureSyncStage;
    stagePrefix?: string;
  }): Promise<GeneratedSurface> {
    let visualSignals: A2uiVisualSignal[] | undefined;
    let experienceDirectiveResponse: ExperienceDirectiveApiResponse | undefined;
    let visualDirectiveResponse: VisualDirectiveApiResponse | undefined;
    const measureAsync = measureStage ?? (async <T,>(_name: string, work: () => Promise<T>) => work());
    const measureSync = measureSyncStage ?? (<T,>(_name: string, work: () => T) => work());
    const stageName = (name: string) => `${stagePrefix}${stagePrefix ? name[0]?.toUpperCase() ?? '' : name[0] ?? ''}${name.slice(1)}`;

    if (profileResponse) {
      visualSignals = extractA2uiVisualSignals({
        surface: experiment,
        prompt: promptText,
        intent,
        actionContext,
      });
      const directiveRequest = {
        surface: experiment,
        source: 'live' as const,
        profileId: profileResponse.profile.profile_id,
        featureIntent: createDirectiveFeatureIntent({ experiment, promptText, actionContext }),
        intent: createDirectiveIntentContext(experiment, intent),
        ...(actionContext ? { actionContext: createDirectiveActionContext(experiment, actionContext) } : {}),
        environment: createDirectiveEnvironment({ actionContext, continuationCoherence }),
        visualSignals,
        allowedComponents: profileResponse.profile.allowed_a2ui_components,
        allowedActions: profileResponse.profile.action_rules.allowed_event_ids,
        llmProvider: generationOptions.llmProvider,
        llmModel: selectedModelFromGenerationOptions(generationOptions),
        llmReasoningEffort: selectedReasoningFromGenerationOptions(generationOptions),
      };
      if (deps.resolveExperienceDirective) {
        experienceDirectiveResponse = await measureAsync(stageName('experienceDirectiveMs'), () =>
          deps.resolveExperienceDirective!(directiveRequest),
        );
        const visualDirective = experienceDirectiveToVisualDirective(experienceDirectiveResponse.directive);
        if (visualDirective) {
          visualDirectiveResponse = {
            surface: experiment,
            source: 'live',
            directive: visualDirective,
            metadata: {
              fetchedAt: experienceDirectiveResponse.metadata.fetchedAt,
              directiveId: visualDirective.directive_id,
              visualProfileId: visualDirective.visual_profile_id,
              transport: experienceDirectiveResponse.metadata.transport,
              endpoint: experienceDirectiveResponse.metadata.endpoint,
              ajkitPath: experienceDirectiveResponse.metadata.ajkitPath,
            },
          };
        }
      } else if (deps.resolveVisualDirective) {
        visualDirectiveResponse = await measureAsync(stageName('visualDirectiveMs'), () =>
          deps.resolveVisualDirective!(directiveRequest),
        );
      }

      if (experienceDirectiveResponse && !visualDirectiveResponse) {
        const visualDirective = experienceDirectiveToVisualDirective(experienceDirectiveResponse.directive);
        if (!visualDirective) {
          throw new Error('AJKit experience directive could not be converted to a visual directive.');
        }
        visualDirectiveResponse = {
          surface: experiment,
          source: 'live',
          directive: visualDirective,
          metadata: {
            fetchedAt: experienceDirectiveResponse.metadata.fetchedAt,
            directiveId: visualDirective.directive_id,
            visualProfileId: visualDirective.visual_profile_id,
            transport: experienceDirectiveResponse.metadata.transport,
            endpoint: experienceDirectiveResponse.metadata.endpoint,
            ajkitPath: experienceDirectiveResponse.metadata.ajkitPath,
          },
        };
      }
    }

    const compilerOptions: A2uiCompilerOptions = {
      visualRules: profileResponse?.profile.visual_rules ?? null,
      visualDirective: visualDirectiveResponse?.directive ?? null,
      experienceDirective: experienceDirectiveResponse?.directive ?? null,
    };

    return {
      intent,
      a2uiMessages: measureSync(stageName('compileMessagesMs'), () =>
        compileMessages
          ? compileMessages(compilerOptions)
          : compileSurfaceIntent({ experiment, intent, compilerOptions }),
      ),
      restaurantDataset,
      continuationCoherence,
      visualSignals,
      experienceDirective: experienceDirectiveResponse?.directive,
      experienceDirectiveMetadata: experienceDirectiveResponse?.metadata,
      visualDirective: visualDirectiveResponse?.directive,
      visualDirectiveMetadata: visualDirectiveResponse?.metadata,
    };
  }

  function fallbackModelEntry(provider: A2uiLlmProvider, model: string): ModelCatalogEntry {
    const isCodex = provider === 'codex-cli';
    return {
      id: model,
      name: model,
      provider,
      source: 'fallback',
      defaultReasoningEffort: isCodex ? deps.codexReasoningEffort : deps.lmStudioReasoningEffort,
      reasoningOptions: isCodex
        ? defaultCodexReasoningOptions(deps.codexReasoningEffort)
        : defaultLmStudioReasoningOptions(),
    };
  }

  app.get('/api/health', async (_request, response) => {
    try {
      const provider = deps.defaultLlmProvider;
      const model = provider === 'codex-cli' ? deps.codexModel : deps.lmStudioModel;
      await deps.assertLlmProviderReady({
        llmProvider: provider,
        codexModel: deps.codexModel,
        lmStudioModel: deps.lmStudioModel,
      });
      response.json({ ok: true, llmProvider: provider, model });
    } catch (error) {
      response.status(503).json({ ok: false, error: (error as Error).message });
    }
  });

  app.get('/api/datasets/restaurant', async (request, response) => {
    let city: 'SF';
    try {
      city = parseRestaurantDatasetCity(parseQueryString(request.query.city, 'SF'));
    } catch (error) {
      response.status(400).json({
        status: 'unavailable',
        city: String(request.query.city ?? 'SF'),
        source: restaurantDataApiBaseUrl() ? 'http' : 'local-source',
        latencyMs: 0,
        error: (error as Error).message,
        warnings: [`restaurant-dataset-unavailable: ${(error as Error).message}`],
      });
      return;
    }

    const dataset = await loadRestaurantDataset({
      city,
      baseUrl: restaurantDataApiBaseUrl(),
    });

    response.status(dataset.status === 'ready' ? 200 : 502).json(dataset);
  });

  app.get('/api/codex/models', async (_request, response) => {
    try {
      const models = await deps.listCodexModels();
      response.json({
        provider: 'codex-cli',
        status: 'ready',
        selectedModel: deps.codexModel,
        selectedReasoningEffort: deps.codexReasoningEffort,
        models,
      });
    } catch (error) {
      response.json({
        provider: 'codex-cli',
        status: 'unavailable',
        selectedModel: deps.codexModel,
        selectedReasoningEffort: deps.codexReasoningEffort,
        models: [fallbackModelEntry('codex-cli', deps.codexModel)],
        warning: (error as Error).message,
      });
    }
  });

  app.get('/api/lmstudio/models', async (_request, response) => {
    try {
      const models = await deps.listLmStudioModelEntries();
      response.json({
        provider: 'lmstudio',
        status: 'ready',
        selectedModel: deps.lmStudioModel,
        selectedReasoningEffort: deps.lmStudioReasoningEffort,
        models,
        warning: 'LM Studio /models does not expose standardized thinking or reasoning controls; using the selected model default.',
      });
    } catch (error) {
      response.json({
        provider: 'lmstudio',
        status: 'unavailable',
        selectedModel: deps.lmStudioModel,
        selectedReasoningEffort: deps.lmStudioReasoningEffort,
        models: [fallbackModelEntry('lmstudio', deps.lmStudioModel)],
        warning: (error as Error).message,
      });
    }
  });

  app.get('/api/dev/generation-profile', async (request, response) => {
    let surface: ProfileSurface;
    let source: ProfileSource;

    try {
      surface = parseProfileSurface(request.query.surface);
      source = parseProfileSource(request.query.source);
    } catch (error) {
      response.status(400).json({ error: (error as Error).message });
      return;
    }

    try {
      const featureIntent =
        typeof request.query.featureIntent === 'string' && request.query.featureIntent.trim().length > 0
          ? request.query.featureIntent.trim()
          : undefined;
      const profileResponse = await deps.loadGenerationProfile({
        surface,
        source,
        featureIntent,
      });
      response.json(profileResponse);
    } catch (error) {
      response.status(502).json({ error: (error as Error).message });
    }
  });

  app.post('/api/ajkit/style-preview', async (request, response) => {
    let experiment: Experiment;
    let llmProvider: A2uiLlmProvider;
    let selectedCodexModel = deps.codexModel;
    let selectedLmStudioModel = deps.lmStudioModel;
    let selectedCodexReasoningEffort = deps.codexReasoningEffort;
    let selectedLmStudioReasoningEffort = deps.lmStudioReasoningEffort;

    try {
      experiment = parseExperiment(request.body?.experiment);
      llmProvider = parseLlmProvider(request.body?.llmProvider, deps.defaultLlmProvider);
      selectedCodexModel = parseOptionalModel(request.body?.codexModel, 'codexModel') ?? deps.codexModel;
      selectedLmStudioModel =
        parseOptionalModel(request.body?.lmStudioModel, 'lmStudioModel') ?? deps.lmStudioModel;
      selectedCodexReasoningEffort =
        parseOptionalModel(request.body?.codexReasoningEffort, 'codexReasoningEffort') ??
        deps.codexReasoningEffort;
      selectedLmStudioReasoningEffort =
        parseOptionalModel(request.body?.lmStudioReasoningEffort, 'lmStudioReasoningEffort') ??
        deps.lmStudioReasoningEffort;
    } catch (error) {
      response.status(400).json({ error: (error as Error).message });
      return;
    }
    const selectedModel = llmProvider === 'codex-cli' ? selectedCodexModel : selectedLmStudioModel;
    const selectedReasoningEffort =
      llmProvider === 'codex-cli' ? selectedCodexReasoningEffort : selectedLmStudioReasoningEffort;

    const startedAt = performance.now();
    const timingStages: TimingStages = {};
    const measureAsyncStage = async <T,>(name: string, work: () => Promise<T>) => {
      const stageStartedAt = performance.now();
      try {
        return await work();
      } finally {
        timingStages[name] = Math.round(performance.now() - stageStartedAt);
      }
    };

    try {
      const featureIntent = createStylePreviewFeatureIntent(experiment);
      const profileResponse = await measureAsyncStage('ajkitProfileMs', () =>
        deps.loadGenerationProfile({
          surface: experiment,
          source: 'live',
          featureIntent,
        }),
      );
      const previewIntent = {
        kind: 'a2ui_style_token_preview',
        surface: experiment,
        contentState: 'empty-before-generation',
      };
      const visualSignals = extractA2uiVisualSignals({
        surface: experiment,
        prompt: featureIntent,
        intent: previewIntent,
      });
      let experienceDirectiveResponse: ExperienceDirectiveApiResponse | undefined;
      let visualDirectiveResponse: VisualDirectiveApiResponse | undefined;
      const directiveRequest: ResolveExperienceDirectiveOptions = {
        surface: experiment,
        source: 'live',
        profileId: profileResponse.profile.profile_id,
        featureIntent,
        intent: previewIntent,
        environment: {
          interaction: 'style-preview',
          renderer: 'a2ui-react-v0.9',
          previewOnly: true,
        },
        visualSignals,
        allowedComponents: profileResponse.profile.allowed_a2ui_components,
        allowedActions: profileResponse.profile.action_rules.allowed_event_ids,
        llmProvider,
        llmModel: selectedModel,
        llmReasoningEffort: selectedReasoningEffort,
      };

      if (deps.resolveExperienceDirective) {
        experienceDirectiveResponse = await measureAsyncStage('experienceDirectiveMs', () =>
          deps.resolveExperienceDirective!(directiveRequest),
        );
        const visualDirective = experienceDirectiveToVisualDirective(experienceDirectiveResponse.directive);
        if (visualDirective) {
          visualDirectiveResponse = {
            surface: experiment,
            source: 'live',
            directive: visualDirective,
            metadata: {
              fetchedAt: experienceDirectiveResponse.metadata.fetchedAt,
              directiveId: visualDirective.directive_id,
              visualProfileId: visualDirective.visual_profile_id,
              transport: experienceDirectiveResponse.metadata.transport,
              endpoint: experienceDirectiveResponse.metadata.endpoint,
              ajkitPath: experienceDirectiveResponse.metadata.ajkitPath,
            },
          };
        }
      } else if (deps.resolveVisualDirective) {
        visualDirectiveResponse = await measureAsyncStage('visualDirectiveMs', () =>
          deps.resolveVisualDirective!(directiveRequest),
        );
      }

      const payload: StylePreviewPayload = {
        experiment,
        llmProvider,
        llmModel: selectedModel,
        llmReasoningEffort: selectedReasoningEffort,
        profileSource: 'live',
        profileSurface: profileResponse.surface,
        profileMetadata: profileResponse.metadata,
        profileVisualRules: profileResponse.profile.visual_rules,
        visualSignals,
        experienceDirective: experienceDirectiveResponse?.directive,
        experienceDirectiveMetadata: experienceDirectiveResponse?.metadata,
        visualDirective: visualDirectiveResponse?.directive,
        visualDirectiveMetadata: visualDirectiveResponse?.metadata,
        authorityPacket: extractAuthorityPacketFromDirective(experienceDirectiveResponse?.directive),
        warnings: createStylePreviewWarnings({
          profileResponse,
          experienceDirective: experienceDirectiveResponse?.directive,
          experienceDirectiveMetadata: experienceDirectiveResponse?.metadata,
        }),
        metrics: {
          latencyMs: Math.round(performance.now() - startedAt),
          model: selectedModel,
          reasoningEffort: selectedReasoningEffort,
          provider: llmProvider,
          stages: timingStages,
        },
      };

      response.json(payload);
    } catch (error) {
      response.status(502).json({
        error: (error as Error).message,
        llmProvider,
        llmModel: selectedModel,
        llmReasoningEffort: selectedReasoningEffort,
        warnings: [`style-preview-unavailable: ${(error as Error).message}`],
        metrics: {
          latencyMs: Math.round(performance.now() - startedAt),
          model: selectedModel,
          reasoningEffort: selectedReasoningEffort,
          provider: llmProvider,
          stages: timingStages,
        },
      });
    }
  });

  app.post('/api/generate-ui', async (request, response) => {
    const prompt = request.body?.prompt;
    if (typeof prompt !== 'string' || prompt.trim().length === 0) {
      response.status(400).json({ error: 'Request body must include a non-empty string prompt.' });
      return;
    }

    let experiment: Experiment;
    let ajkitMcpEnabled: boolean;
    let actionContext: Record<string, unknown> | undefined;
    let llmProvider: A2uiLlmProvider;
    let selectedCodexModel = deps.codexModel;
    let selectedLmStudioModel = deps.lmStudioModel;
    let selectedCodexReasoningEffort = deps.codexReasoningEffort;
    let selectedLmStudioReasoningEffort = deps.lmStudioReasoningEffort;
    try {
      experiment = parseExperiment(request.body?.experiment);
      ajkitMcpEnabled = parseAjkitMcpEnabled(request.body?.ajkitMcpEnabled);
      actionContext = parseActionContext(request.body?.actionContext);
      llmProvider = parseLlmProvider(request.body?.llmProvider, deps.defaultLlmProvider);
      selectedCodexModel = parseOptionalModel(request.body?.codexModel, 'codexModel') ?? deps.codexModel;
      selectedLmStudioModel =
        parseOptionalModel(request.body?.lmStudioModel, 'lmStudioModel') ?? deps.lmStudioModel;
      selectedCodexReasoningEffort =
        parseOptionalModel(request.body?.codexReasoningEffort, 'codexReasoningEffort') ??
        deps.codexReasoningEffort;
      selectedLmStudioReasoningEffort =
        parseOptionalModel(request.body?.lmStudioReasoningEffort, 'lmStudioReasoningEffort') ??
        deps.lmStudioReasoningEffort;
    } catch (error) {
      response.status(400).json({ error: (error as Error).message });
      return;
    }
    const selectedModel = llmProvider === 'codex-cli' ? selectedCodexModel : selectedLmStudioModel;
    const selectedReasoningEffort =
      llmProvider === 'codex-cli' ? selectedCodexReasoningEffort : selectedLmStudioReasoningEffort;

    const startedAt = performance.now();
    const timingStages: TimingStages = {};
    const measureStage = async <T,>(name: string, work: () => Promise<T>): Promise<T> => {
      const stageStartedAt = performance.now();
      try {
        return await work();
      } finally {
        timingStages[name] = Math.round(performance.now() - stageStartedAt);
      }
    };
    const measureSyncStage = <T,>(name: string, work: () => T): T => {
      const stageStartedAt = performance.now();
      try {
        return work();
      } finally {
        timingStages[name] = Math.round(performance.now() - stageStartedAt);
      }
    };
    const promptText = prompt.trim();
    try {
      const profileResponse = ajkitMcpEnabled
        ? await measureStage('ajkitProfileMs', () => deps.loadGenerationProfile({
            surface: experiment,
            source: 'live',
            featureIntent: promptText,
          }))
        : null;
      const generationOptions = createGenerationOptions({
        generationProfile: profileResponse?.profile ?? null,
        llmProvider,
        codexModel: selectedCodexModel,
        lmStudioModel: selectedLmStudioModel,
        codexReasoningEffort: selectedCodexReasoningEffort,
        lmStudioReasoningEffort: selectedLmStudioReasoningEffort,
      });
      const restaurantDataset = experiment === 'restaurant'
        ? await measureStage('restaurantDatasetMs', async () => {
            const dataset = await loadRestaurantDataset({
              city: 'SF',
              baseUrl: restaurantDataApiBaseUrl(),
              maxRestaurants: 500,
            });
            if (dataset.status === 'unavailable') {
              throw new Error(`Restaurant dataset unavailable: ${dataset.error}`);
            }
            return dataset;
          })
        : undefined;

      await measureStage('providerReadyMs', () =>
        deps.assertLlmProviderReady({
          llmProvider,
          codexModel: selectedCodexModel,
          lmStudioModel: selectedLmStudioModel,
          codexReasoningEffort: selectedCodexReasoningEffort,
          lmStudioReasoningEffort: selectedLmStudioReasoningEffort,
        }),
      );
      let generated: GeneratedSurface | null = null;
      let initialSchemaError: ZodError | undefined;
      let profileValidation: ProfileValidationResult | undefined;
      let profileRepair: ProfileRepair | undefined;

      try {
        const rawIntent = await measureStage('intentMs', () => generateSurfaceIntent({
          experiment,
          promptText,
          generationOptions,
        }));
        const prepared = await measureStage('prepareIntentMs', () => prepareIntentForCompilation({
          experiment,
          promptText,
          rawIntent,
          profileResponse,
          actionContext,
          restaurantDataset,
          generationOptions,
        }));
        generated = await measureStage('compileDirectiveMs', () => compileGeneratedSurface({
          experiment,
          promptText,
          intent: prepared.intent,
          profileResponse,
          actionContext: prepared.actionContextForCompilation ?? actionContext,
          continuationCoherence: prepared.continuationCoherence,
          restaurantDataset: prepared.restaurantDataset,
          compileMessages: prepared.compileMessages,
          generationOptions,
          measureStage,
          measureSyncStage,
        }));
      } catch (error) {
        if (!profileResponse || !(error instanceof ZodError)) {
          throw error;
        }
        initialSchemaError = error;
      }

      if (generated && profileResponse) {
        profileValidation = measureSyncStage('profileValidationMs', () =>
          validateGeneratedSurface(generated as GeneratedSurface, profileResponse.profile),
        );
      }

      const recoveredRedacted = generated?.continuationCoherence?.status === 'recovered-redacted';

      if (profileResponse && !recoveredRedacted && (initialSchemaError || !validationPassed(profileValidation))) {
        const issueCount = countValidationIssues(profileValidation, initialSchemaError);
        const repairPrompt = buildProfileRepairPrompt({
          originalPrompt: promptText,
          experiment,
          profile: profileResponse.profile,
          invalidIntent: generated?.intent,
          validation: profileValidation,
          schemaError: initialSchemaError,
        });

        let repaired: GeneratedSurface | undefined;
        let repairSchemaError: ZodError | undefined;
        for (const attempt of [0, 1] as const) {
          const isSchemaRetry = attempt === 1;
          const currentRepairPrompt = isSchemaRetry
            ? buildProfileSchemaRepairPrompt({
                originalPrompt: promptText,
                experiment,
                profile: profileResponse.profile,
                invalidIntent: generated?.intent,
                validation: profileValidation,
                schemaError: initialSchemaError,
                previousRepairSchemaError: repairSchemaError as ZodError,
              })
            : repairPrompt;
          const stagePrefix = isSchemaRetry ? 'repairSchemaRetry' : 'repair';

          try {
            const rawRepairedIntent = await measureStage(`${stagePrefix}IntentMs`, () => generateSurfaceIntent({
              experiment,
              promptText: currentRepairPrompt,
              generationOptions,
            }));
            const preparedRepair = await measureStage(`${stagePrefix}PrepareIntentMs`, () => prepareIntentForCompilation({
              experiment,
              promptText,
              rawIntent: rawRepairedIntent,
              profileResponse,
              actionContext,
              restaurantDataset,
              generationOptions,
            }));
            repaired = await measureStage(`${stagePrefix}CompileDirectiveMs`, () => compileGeneratedSurface({
              experiment,
              promptText,
              intent: preparedRepair.intent,
              profileResponse,
              actionContext: preparedRepair.actionContextForCompilation ?? actionContext,
              continuationCoherence: preparedRepair.continuationCoherence,
              restaurantDataset: preparedRepair.restaurantDataset,
              compileMessages: preparedRepair.compileMessages,
              generationOptions,
              measureStage,
              measureSyncStage,
              stagePrefix,
            }));
            break;
          } catch (error) {
            if (error instanceof ZodError && !isSchemaRetry) {
              repairSchemaError = error;
              continue;
            }

            if (error instanceof ZodError) {
              throw new AjkitProfileRepairError(
                'AJKit profile repair failed intent schema validation.',
                {
                  schema: error.flatten(),
                  previousSchema: initialSchemaError?.flatten(),
                  previousRepairSchema: repairSchemaError?.flatten(),
                  profileValidation,
                },
                { attempted: true, status: 'failed', issueCount },
              );
            }
            throw error;
          }
        }

        if (!repaired) {
          throw new AjkitProfileRepairError(
            'AJKit profile repair failed intent schema validation.',
            {
              previousSchema: initialSchemaError?.flatten(),
              previousRepairSchema: repairSchemaError?.flatten(),
              profileValidation,
            },
            { attempted: true, status: 'failed', issueCount },
          );
        }

        const repairValidation = measureSyncStage('repairProfileValidationMs', () =>
          validateGeneratedSurface(repaired, profileResponse.profile),
        );
        const repairRecoveredRedacted = repaired.continuationCoherence?.status === 'recovered-redacted';
        if (!repairRecoveredRedacted && !validationPassed(repairValidation)) {
          throw new AjkitProfileRepairError(
            'AJKit profile repair failed profile validation.',
            {
              profileValidation: repairValidation,
              invalidIntent: repaired.intent,
            },
            { attempted: true, status: 'failed', issueCount },
          );
        }

        generated = repaired;
        profileValidation = repairValidation;
        profileRepair = {
          attempted: true,
          status: repairRecoveredRedacted ? 'failed' : 'passed',
          issueCount,
        };
      } else if (profileResponse) {
        profileRepair = { attempted: false, status: 'not-needed', issueCount: 0 };
      }

      if (!generated) {
        throw initialSchemaError ?? new Error('The local generator did not return a surface.');
      }

      const latencyMs = Math.round(performance.now() - startedAt);
      const latencyTarget = createLatencyTarget(experiment, ajkitMcpEnabled, latencyMs);
      const authorityPacket = extractAuthorityPacket(generated);
      const warnings = createGenerationWarnings({
        ajkitMcpEnabled,
        experiment,
        profileResponse,
        generated,
        profileRepair,
        latencyTarget,
      });

      response.json({
        experiment,
        llmProvider,
        llmModel: selectedModel,
        llmReasoningEffort: selectedReasoningEffort,
        intent: generated.intent,
        a2uiMessages: generated.a2uiMessages,
        restaurantDataset: generated.restaurantDataset,
        continuationCoherence: generated.continuationCoherence,
        ajkitMcpEnabled,
        profileValidation,
        profileRepair,
        profileProvenance: profileResponse?.profile.provenance,
        profileSource: profileResponse?.source,
        profileSurface: profileResponse?.surface,
        profileMetadata: profileResponse?.metadata,
        profileVisualRules: profileResponse?.profile.visual_rules,
        visualSignals: generated.visualSignals,
        experienceDirective: generated.experienceDirective,
        experienceDirectiveMetadata: generated.experienceDirectiveMetadata,
        visualDirective: generated.visualDirective,
        visualDirectiveMetadata: generated.visualDirectiveMetadata,
        profileUsedForGeneration: Boolean(profileResponse),
        authorityPacket,
        latencyTarget,
        warnings,
        metrics: {
          latencyMs,
          model: selectedModel,
          provider: llmProvider,
          reasoningEffort: selectedReasoningEffort,
          stages: timingStages,
        },
      });
    } catch (error) {
      if (error instanceof AjkitProfileRepairError) {
        response.status(422).json({
          error: error.message,
          details: error.details,
          profileRepair: error.profileRepair,
        });
        return;
      }
      const status = error instanceof ZodError ? 422 : 502;
      response.status(status).json({
        error: error instanceof ZodError ? 'Model output failed intent validation.' : (error as Error).message,
        details: error instanceof ZodError ? error.flatten() : undefined,
      });
    }
  });

  return app;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  const app = createApp();
  app.listen(port, '127.0.0.1', () => {
    console.log(`A2UI local Gemma API listening on http://127.0.0.1:${port}`);
  });
}
