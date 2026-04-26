import {
  Component,
  StrictMode,
  useEffect,
  useMemo,
  useRef,
  useState,
  type CSSProperties,
  type ReactNode,
} from 'react';
import { createRoot } from 'react-dom/client';
import { MessageProcessor, type A2uiClientAction, type A2uiMessage, type SurfaceModel } from '@a2ui/web_core/v0_9';
import { A2uiSurface, MarkdownContext, basicCatalog, type ReactComponentImplementation } from '@a2ui/react/v0_9';
import { buildActionContinuationPrompt } from './actionContinuation';
import {
  adaptA2uiMessagesForHost,
  type A2uiHostActionSlot,
  type A2uiHostActionSlotDiagnostics,
} from './a2uiHostAdapter';
import { restaurantSurfaceId } from '../shared/a2uiCompiler';
import { candidateReviewSurfaceId } from '../shared/candidateReviewA2uiCompiler';
import type { CandidateReviewUiIntent } from '../shared/candidateReviewIntent';
import { eventOpsSurfaceId } from '../shared/eventOpsA2uiCompiler';
import type { EventOpsUiIntent } from '../shared/eventOpsIntent';
import { eventOpsPromptExample } from '../shared/eventOpsPromptExample';
import { homeProjectSurfaceId } from '../shared/homeProjectA2uiCompiler';
import type { HomeProjectUiIntent } from '../shared/homeProjectIntent';
import { homeProjectPromptExample } from '../shared/homeProjectPromptExample';
import { issueTriageSurfaceId } from '../shared/issueTriageA2uiCompiler';
import type { IssueTriageUiIntent } from '../shared/issueTriageIntent';
import { lessonPlanSurfaceId } from '../shared/lessonPlanA2uiCompiler';
import type { LessonPlanUiIntent } from '../shared/lessonPlanIntent';
import { lessonPlanPromptExample } from '../shared/lessonPlanPromptExample';
import type { RestaurantUiIntent } from '../shared/restaurantIntent';
import {
  exampleCandidateReviewProfileIntent,
  exampleCandidateReviewProfileMessages,
} from '../shared/a2ui-generation-profiles/candidate-review/examples';
import {
  exampleEventOpsProfileIntent,
  exampleEventOpsProfileMessages,
} from '../shared/a2ui-generation-profiles/event-ops/examples';
import {
  exampleHomeProjectProfileIntent,
  exampleHomeProjectProfileMessages,
} from '../shared/a2ui-generation-profiles/home-project/examples';
import {
  exampleIssueTriageProfileIntent,
  exampleIssueTriageProfileMessages,
} from '../shared/a2ui-generation-profiles/issue-triage/examples';
import {
  exampleLessonPlanProfileIntent,
  exampleLessonPlanProfileMessages,
} from '../shared/a2ui-generation-profiles/lesson-plan/examples';
import {
  exampleRestaurantProfileIntent,
  exampleRestaurantProfileMessages,
} from '../shared/a2ui-generation-profiles/restaurant/examples';
import {
  exampleTravelProfileIntent,
  exampleTravelProfileMessages,
} from '../shared/a2ui-generation-profiles/travel/examples';
import {
  validateIntentAgainstProfile,
  validateMessagesAgainstProfile,
} from '../shared/a2ui-generation-profiles/core/validate';
import { travelSurfaceId } from '../shared/travelA2uiCompiler';
import type { TravelUiIntent } from '../shared/travelIntent';
import type {
  A2uiGenerationProfileValidation,
  GenerationProfileApiResponse,
  GenerationProfileSurface,
  ProfileSource,
} from '../shared/a2ui-generation-profiles/core/types';
import {
  experienceDirectiveToVisualDirective,
  visualDirectiveToCssVariables,
  type A2uiAuthorityPacket,
  type A2uiExperienceDirective,
  type A2uiVisualDirective,
  type A2uiVisualRules,
  type A2uiVisualSignal,
} from '../shared/a2uiVisualRules';
import type { A2uiContinuationCoherenceMetadata } from '../shared/a2uiContinuationCoherence';
import './styles.css';

type Experiment =
  | 'restaurant'
  | 'travel'
  | 'candidate-review'
  | 'issue-triage'
  | 'event-ops'
  | 'lesson-plan'
  | 'home-project';
type ResponseExperiment = Experiment | 'a2ui-inspector';
type LlmProvider = 'codex-cli' | 'lmstudio';
type ProviderCatalogStatus = 'loading' | 'ready' | 'unavailable';
type ProductIntent =
  | RestaurantUiIntent
  | TravelUiIntent
  | CandidateReviewUiIntent
  | IssueTriageUiIntent
  | EventOpsUiIntent
  | LessonPlanUiIntent
  | HomeProjectUiIntent;

type GenerateUiResponse = {
  experiment: ResponseExperiment;
  llmProvider?: LlmProvider;
  llmModel?: string;
  llmReasoningEffort?: string;
  intent: ProductIntent | Record<string, unknown>;
  a2uiMessages: Record<string, unknown>[];
  profileValidation?: {
    intent: A2uiGenerationProfileValidation;
    messages: A2uiGenerationProfileValidation;
  };
  profileProvenance?: Record<string, unknown>;
  profileSource?: ProfileSource;
  profileSurface?: GenerationProfileSurface;
  profileMetadata?: GenerationProfileApiResponse['metadata'];
  profileVisualRules?: A2uiVisualRules;
  visualSignals?: A2uiVisualSignal[];
  experienceDirective?: A2uiExperienceDirective;
  experienceDirectiveMetadata?: {
    fetchedAt: string;
    directiveId: string;
    visualProfileId: A2uiExperienceDirective['visual']['visual_profile_id'];
    transport: string;
    endpoint?: string;
    ajkitPath?: string;
    fallbackReason?: string;
  };
  visualDirective?: A2uiVisualDirective;
  visualDirectiveMetadata?: {
    fetchedAt: string;
    directiveId: string;
    visualProfileId: A2uiVisualDirective['visual_profile_id'];
    transport: string;
    endpoint?: string;
    ajkitPath?: string;
  };
  profileUsedForGeneration?: boolean;
  authorityPacket?: A2uiAuthorityPacket;
  latencyTarget?: {
    targetMs: number;
    status: 'pass' | 'warn';
    actualMs: number;
  };
  profileRepair?: {
    attempted: boolean;
    status: 'not-needed' | 'passed' | 'failed';
    issueCount: number;
  };
  restaurantDataset?: RestaurantDatasetResponse;
  continuationCoherence?: A2uiContinuationCoherenceMetadata;
  ajkitMcpEnabled?: boolean;
  warnings?: string[];
  metrics: {
    latencyMs: number;
    model: string;
    provider?: LlmProvider;
    reasoningEffort?: string;
    stages?: Record<string, number>;
  };
};

type StylePreviewResponse = {
  experiment: Experiment;
  llmProvider?: LlmProvider;
  llmModel?: string;
  llmReasoningEffort?: string;
  profileSource?: ProfileSource;
  profileSurface?: GenerationProfileSurface;
  profileMetadata?: GenerationProfileApiResponse['metadata'];
  profileVisualRules?: A2uiVisualRules;
  visualSignals?: A2uiVisualSignal[];
  experienceDirective?: A2uiExperienceDirective;
  experienceDirectiveMetadata?: {
    fetchedAt: string;
    directiveId: string;
    visualProfileId: A2uiExperienceDirective['visual']['visual_profile_id'];
    transport: string;
    endpoint?: string;
    ajkitPath?: string;
    fallbackReason?: string;
  };
  visualDirective?: A2uiVisualDirective;
  visualDirectiveMetadata?: {
    fetchedAt: string;
    directiveId: string;
    visualProfileId: A2uiVisualDirective['visual_profile_id'];
    transport: string;
    endpoint?: string;
    ajkitPath?: string;
  };
  authorityPacket?: A2uiAuthorityPacket;
  warnings?: string[];
  metrics?: {
    latencyMs: number;
    model: string;
    provider?: LlmProvider;
    reasoningEffort?: string;
    stages?: Record<string, number>;
  };
};

type RestaurantDatasetResponse = {
  status: 'ready' | 'unavailable';
  city: string;
  datasetId?: string;
  endpoint?: string;
  source?: 'local-source' | 'http';
  sourceRecordCount?: number;
  recordCount?: number;
  latencyMs: number;
  restaurants?: Array<Record<string, unknown>>;
  error?: string;
  warnings?: string[];
};

type ReasoningOption = {
  id: string;
  label: string;
  description?: string;
  default?: boolean;
};

type ProviderModelOption = {
  id: string;
  name: string;
  provider: LlmProvider;
  source: 'catalog' | 'fallback';
  description?: string;
  defaultReasoningEffort?: string;
  reasoningOptions: ReasoningOption[];
};

type ProviderCatalogResponse = {
  provider: LlmProvider;
  status: 'ready' | 'unavailable';
  selectedModel: string;
  selectedReasoningEffort?: string;
  models: ProviderModelOption[];
  warning?: string;
};

type Status = 'idle' | 'loading' | 'success' | 'error';
type StylePreviewStatus = 'idle' | 'loading' | 'applied' | 'unavailable' | 'baseline-disabled';
type RailSectionKey = 'actionLog' | 'diagnostics';

const searchParams = new URLSearchParams(window.location.search);
const inspectorParam = searchParams.get('a2uiInspector');
const legacyInspectorParam = searchParams.get('a2uiProof');
const devInspectorEnabled =
  ['localhost', '127.0.0.1'].includes(window.location.hostname) &&
  (inspectorParam === 'profile' || inspectorParam === 'constraints' || legacyInspectorParam === 'constraints');
const initialInspectorSurface = parseInspectorSurface(searchParams.get('surface'));
const initialInspectorSource = parseInspectorSource(searchParams.get('source'));

const productExperiments: Experiment[] = [
  'restaurant',
  'travel',
  'candidate-review',
  'issue-triage',
  'event-ops',
  'lesson-plan',
  'home-project',
];
const profileSources: ProfileSource[] = ['fixture', 'live'];
const markdownHeadingPattern = /^\s*#{1,6}\s+([\s\S]*)$/;
const markdownCaptionPattern = /^\*([\s\S]*)\*$/;

const codexReasoningFallback: ReasoningOption[] = [
  { id: 'low', label: 'Low', description: 'Fast responses with lighter reasoning' },
  { id: 'medium', label: 'Medium', description: 'Balances speed and reasoning depth for everyday tasks', default: true },
  { id: 'high', label: 'High', description: 'Greater reasoning depth for complex problems' },
  { id: 'xhigh', label: 'Extra high', description: 'Extra high reasoning depth for complex problems' },
];
const lmStudioReasoningFallback: ReasoningOption[] = [
  {
    id: 'provider-default',
    label: 'Model default',
    description: 'LM Studio /models does not expose standardized thinking or reasoning controls.',
    default: true,
  },
];

const experimentConfigs: Record<
  Experiment,
  {
    label: string;
    promptLabel: string;
    defaultPrompt: string;
    emptyState: string;
    surfaceId: string;
  }
> = {
  restaurant: {
    label: 'Restaurant',
    promptLabel: 'Restaurant request',
    defaultPrompt: 'Book a table for 2 tomorrow at 7 near Hayes Valley for Italian food.',
    emptyState: 'Generate a restaurant booking UI from the local Gemma model.',
    surfaceId: restaurantSurfaceId,
  },
  travel: {
    label: 'Travel',
    promptLabel: 'Travel request',
    defaultPrompt:
      'Plan a 3-day weekend trip to Portland for two people, relaxed pace, good food and walkable neighborhoods, budget around $900.',
    emptyState: 'Generate a weekend city itinerary UI from the local Gemma model.',
    surfaceId: travelSurfaceId,
  },
  'candidate-review': {
    label: 'Candidate Review',
    promptLabel: 'Candidate review request',
    defaultPrompt:
      'Review three senior product design candidates for a growth team role. Show role context, review criteria, strengths, concerns, recommendations, and next-step actions.',
    emptyState: 'Generate a hiring candidate review UI from the local Gemma model.',
    surfaceId: candidateReviewSurfaceId,
  },
  'issue-triage': {
    label: 'Issue Triage',
    promptLabel: 'Issue triage request',
    defaultPrompt:
      'Triage the top payments reliability bugs before Friday release cut. Show triage context, criteria, issue evidence, recommendations, and next-step actions.',
    emptyState: 'Generate an engineering issue triage UI from the local Gemma model.',
    surfaceId: issueTriageSurfaceId,
  },
  'event-ops': {
    label: 'Event Ops',
    promptLabel: 'Event operations request',
    defaultPrompt: eventOpsPromptExample.prompt,
    emptyState: 'Generate an event operations UI from the local Gemma model.',
    surfaceId: eventOpsSurfaceId,
  },
  'lesson-plan': {
    label: 'Lesson Plan',
    promptLabel: 'Lesson planning request',
    defaultPrompt: lessonPlanPromptExample.prompt,
    emptyState: 'Generate an adaptive lesson planning UI from the local Gemma model.',
    surfaceId: lessonPlanSurfaceId,
  },
  'home-project': {
    label: 'Home Project',
    promptLabel: 'Home project request',
    defaultPrompt: homeProjectPromptExample.prompt,
    emptyState: 'Generate a home project planning UI from the local Gemma model.',
    surfaceId: homeProjectSurfaceId,
  },
};

const allSurfaceIds = Object.values(experimentConfigs).map((config) => config.surfaceId);

const inspectorFixtures: Record<
  GenerationProfileSurface,
  {
    intent: ProductIntent;
    messages: Record<string, unknown>[];
    surfaceId: string;
  }
> = {
  restaurant: {
    intent: exampleRestaurantProfileIntent,
    messages: exampleRestaurantProfileMessages,
    surfaceId: restaurantSurfaceId,
  },
  travel: {
    intent: exampleTravelProfileIntent,
    messages: exampleTravelProfileMessages,
    surfaceId: travelSurfaceId,
  },
  'candidate-review': {
    intent: exampleCandidateReviewProfileIntent,
    messages: exampleCandidateReviewProfileMessages,
    surfaceId: candidateReviewSurfaceId,
  },
  'issue-triage': {
    intent: exampleIssueTriageProfileIntent,
    messages: exampleIssueTriageProfileMessages,
    surfaceId: issueTriageSurfaceId,
  },
  'event-ops': {
    intent: exampleEventOpsProfileIntent,
    messages: exampleEventOpsProfileMessages,
    surfaceId: eventOpsSurfaceId,
  },
  'lesson-plan': {
    intent: exampleLessonPlanProfileIntent,
    messages: exampleLessonPlanProfileMessages,
    surfaceId: lessonPlanSurfaceId,
  },
  'home-project': {
    intent: exampleHomeProjectProfileIntent,
    messages: exampleHomeProjectProfileMessages,
    surfaceId: homeProjectSurfaceId,
  },
};

function formatLatency(milliseconds: number) {
  const seconds = milliseconds / 1000;
  const roundedSeconds = Math.max(0, Math.round(seconds));

  if (roundedSeconds < 60) {
    return `${seconds < 10 ? Number(seconds.toFixed(1)) : roundedSeconds}s`;
  }

  const minutes = Math.floor(roundedSeconds / 60);
  const remainingSeconds = roundedSeconds % 60;
  return remainingSeconds > 0 ? `${minutes}m ${remainingSeconds}s` : `${minutes}m`;
}

function ensureModelOption(
  models: ProviderModelOption[],
  selectedModel: string,
  provider: LlmProvider,
) {
  if (models.some((model) => model.id === selectedModel)) {
    return models;
  }

  return [
    {
      id: selectedModel,
      name: selectedModel,
      provider,
      source: 'fallback' as const,
      defaultReasoningEffort: provider === 'codex-cli' ? 'medium' : 'provider-default',
      reasoningOptions: provider === 'codex-cli' ? codexReasoningFallback : lmStudioReasoningFallback,
    },
    ...models,
  ];
}

function reasoningOptionsForModel(
  models: ProviderModelOption[],
  selectedModel: string,
  provider: LlmProvider,
) {
  const model = ensureModelOption(models, selectedModel, provider).find((option) => option.id === selectedModel);
  const options = model?.reasoningOptions?.length
    ? model.reasoningOptions
    : provider === 'codex-cli'
      ? codexReasoningFallback
      : lmStudioReasoningFallback;
  const defaultReasoningEffort =
    model?.defaultReasoningEffort ?? options.find((option) => option.default)?.id ?? options[0]?.id ?? 'provider-default';

  return {
    options,
    defaultReasoningEffort,
  };
}

function reasoningLabel(options: ReasoningOption[], selected: string) {
  return options.find((option) => option.id === selected)?.label ?? selected;
}

function escapeHtml(value: string) {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

async function renderA2uiTextMarkdown(markdown: string) {
  const headingMatch = markdown.match(markdownHeadingPattern);
  const captionMatch = markdown.match(markdownCaptionPattern);
  const plainText = headingMatch?.[1] ?? captionMatch?.[1] ?? markdown;

  return escapeHtml(plainText).replace(/\r?\n/g, '<br />');
}

function parseInspectorSurface(value: string | null): GenerationProfileSurface {
  if (
    value === 'travel' ||
    value === 'candidate-review' ||
    value === 'issue-triage' ||
    value === 'event-ops' ||
    value === 'lesson-plan' ||
    value === 'home-project'
  ) {
    return value;
  }

  return 'restaurant';
}

function parseInspectorSource(value: string | null): ProfileSource {
  return value === 'live' ? 'live' : 'fixture';
}

function syncInspectorSearchParams(surface: GenerationProfileSurface, source: ProfileSource) {
  const nextSearchParams = new URLSearchParams(window.location.search);
  nextSearchParams.set('a2uiInspector', inspectorParam === 'constraints' ? 'constraints' : 'profile');
  nextSearchParams.delete('a2uiProof');
  nextSearchParams.set('surface', surface);

  if (source === 'live') {
    nextSearchParams.set('source', 'live');
  } else {
    nextSearchParams.delete('source');
  }

  const nextUrl = `${window.location.pathname}?${nextSearchParams.toString()}${window.location.hash}`;
  window.history.replaceState(null, '', nextUrl);
}

function App() {
  const [experiment, setExperiment] = useState<Experiment>('restaurant');
  const [inspectorSurface, setInspectorSurface] = useState<GenerationProfileSurface>(
    initialInspectorSurface,
  );
  const [inspectorSource, setInspectorSource] = useState<ProfileSource>(initialInspectorSource);
  const [prompt, setPrompt] = useState(experimentConfigs.restaurant.defaultPrompt);
  const [status, setStatus] = useState<Status>('idle');
  const [error, setError] = useState<string | null>(null);
  const [response, setResponse] = useState<GenerateUiResponse | null>(null);
  const [responsePrompt, setResponsePrompt] = useState<string | null>(null);
  const [surface, setSurface] = useState<SurfaceModel<ReactComponentImplementation> | null>(null);
  const [renderError, setRenderError] = useState<string | null>(null);
  const [actionLog, setActionLog] = useState<A2uiClientAction[]>([]);
  const [ajkitMcpEnabled, setAjkitMcpEnabled] = useState(true);
  const [providerDrawerOpen, setProviderDrawerOpen] = useState(false);
  const [llmProvider, setLlmProvider] = useState<LlmProvider>('codex-cli');
  const [codexModel, setCodexModel] = useState('gpt-5.5');
  const [lmStudioModel, setLmStudioModel] = useState('google/gemma-4-e2b');
  const [codexReasoningEffort, setCodexReasoningEffort] = useState('medium');
  const [lmStudioReasoningEffort, setLmStudioReasoningEffort] = useState('provider-default');
  const [codexModels, setCodexModels] = useState<ProviderModelOption[]>([
    {
      id: 'gpt-5.5',
      name: 'gpt-5.5',
      provider: 'codex-cli',
      source: 'fallback',
      defaultReasoningEffort: 'medium',
      reasoningOptions: codexReasoningFallback,
    },
  ]);
  const [lmStudioModels, setLmStudioModels] = useState<ProviderModelOption[]>([
    {
      id: 'google/gemma-4-e2b',
      name: 'google/gemma-4-e2b',
      provider: 'lmstudio',
      source: 'fallback',
      defaultReasoningEffort: 'provider-default',
      reasoningOptions: lmStudioReasoningFallback,
    },
  ]);
  const [providerCatalogStatus, setProviderCatalogStatus] = useState<Record<LlmProvider, ProviderCatalogStatus>>({
    'codex-cli': 'loading',
    lmstudio: 'loading',
  });
  const [providerCatalogWarnings, setProviderCatalogWarnings] = useState<Record<LlmProvider, string | null>>({
    'codex-cli': null,
    lmstudio: null,
  });
  const [stylePreview, setStylePreview] = useState<StylePreviewResponse | null>(null);
  const [stylePreviewStatus, setStylePreviewStatus] = useState<StylePreviewStatus>(
    devInspectorEnabled ? 'idle' : 'loading',
  );
  const [stylePreviewError, setStylePreviewError] = useState<string | null>(null);
  const [restaurantDataset, setRestaurantDataset] = useState<RestaurantDatasetResponse | null>(null);
  const [restaurantDatasetStatus, setRestaurantDatasetStatus] =
    useState<'idle' | 'loading' | 'ready' | 'unavailable'>(devInspectorEnabled ? 'idle' : 'loading');
  const [restaurantDatasetError, setRestaurantDatasetError] = useState<string | null>(null);
  const [primaryActionSlot, setPrimaryActionSlot] = useState<A2uiHostActionSlot | null>(null);
  const [hostActionSlotDiagnostics, setHostActionSlotDiagnostics] =
    useState<A2uiHostActionSlotDiagnostics | null>(null);
  const [railSections, setRailSections] = useState<Record<RailSectionKey, boolean>>({
    actionLog: true,
    diagnostics: true,
  });
  const handleGeneratedActionRef = useRef<(action: A2uiClientAction) => void>(() => {});
  const inspectorLoadIdRef = useRef(0);
  const stylePreviewLoadIdRef = useRef(0);
  const restaurantDatasetLoadIdRef = useRef(0);

  const processor = useMemo(
    () =>
      new MessageProcessor([basicCatalog], (action) => {
        handleGeneratedActionRef.current(action);
      }),
    [],
  );
  const activeExperiment = experimentConfigs[experiment];
  const activeSurfaceId = devInspectorEnabled ? inspectorFixtures[inspectorSurface].surfaceId : activeExperiment.surfaceId;
  const activeModel = llmProvider === 'codex-cli' ? codexModel : lmStudioModel;
  const codexReasoningCatalog = reasoningOptionsForModel(codexModels, codexModel, 'codex-cli');
  const lmStudioReasoningCatalog = reasoningOptionsForModel(lmStudioModels, lmStudioModel, 'lmstudio');
  const activeReasoningEffort = llmProvider === 'codex-cli' ? codexReasoningEffort : lmStudioReasoningEffort;
  const activeReasoningOptions =
    llmProvider === 'codex-cli' ? codexReasoningCatalog.options : lmStudioReasoningCatalog.options;
  const activeReasoningLabel = reasoningLabel(activeReasoningOptions, activeReasoningEffort);
  const providerLabel = llmProvider === 'codex-cli' ? 'Codex CLI' : 'LM Studio';
  const activeProviderStatus = providerCatalogStatus[llmProvider];
  const activeProviderWarning = providerCatalogWarnings[llmProvider];
  const lastProviderLatency = response?.metrics.latencyMs ?? stylePreview?.metrics?.latencyMs;

  useEffect(() => {
    if (devInspectorEnabled) {
      syncInspectorSearchParams(inspectorSurface, inspectorSource);
      loadInspectorUi(inspectorSurface, inspectorSource);
    }
  }, [inspectorSource, inspectorSurface]);

  useEffect(() => {
    if (devInspectorEnabled) {
      return;
    }

    void loadProviderCatalogs();
  }, []);

  useEffect(() => {
    if (devInspectorEnabled || !providerDrawerOpen) {
      return;
    }

    void loadProviderCatalogs();
  }, [providerDrawerOpen]);

  useEffect(() => {
    if (devInspectorEnabled) {
      return;
    }

    if (experiment !== 'restaurant') {
      restaurantDatasetLoadIdRef.current += 1;
      setRestaurantDataset(null);
      setRestaurantDatasetError(null);
      setRestaurantDatasetStatus('idle');
      return;
    }

    loadRestaurantDataset();
  }, [experiment]);

  useEffect(() => {
    if (devInspectorEnabled) {
      return;
    }

    if (!ajkitMcpEnabled) {
      stylePreviewLoadIdRef.current += 1;
      setStylePreview(null);
      setStylePreviewError(null);
      setStylePreviewStatus('baseline-disabled');
      return;
    }

    loadStylePreview(experiment);
  }, [ajkitMcpEnabled, codexModel, codexReasoningEffort, experiment, lmStudioModel, lmStudioReasoningEffort, llmProvider]);

  useEffect(() => {
    const created = processor.onSurfaceCreated((nextSurface) => {
      if (nextSurface.id === activeSurfaceId) {
        setSurface(nextSurface);
      }
    });
    const deleted = processor.onSurfaceDeleted((id) => {
      if (id === activeSurfaceId) {
        setSurface(null);
      }
    });

    return () => {
      created.unsubscribe();
      deleted.unsubscribe();
    };
  }, [activeSurfaceId, processor]);

  function clearSurfaces() {
    processor.processMessages(
      allSurfaceIds.map((surfaceId) => ({
        version: 'v0.9',
        deleteSurface: { surfaceId },
      })) as unknown as A2uiMessage[],
    );
    setSurface(null);
    setPrimaryActionSlot(null);
    setHostActionSlotDiagnostics(null);
  }

  function processHostAdaptedMessages({
    a2uiMessages,
    surfaceId,
    hostExperiment,
  }: {
    a2uiMessages: Record<string, unknown>[];
    surfaceId: string;
    hostExperiment: string;
  }) {
    const adapted = adaptA2uiMessagesForHost({
      a2uiMessages,
      experiment: hostExperiment,
      surfaceId,
      hostCapabilities: { formFactor: 'mobile-preview' },
    });

    processor.processMessages(adapted.renderMessages as unknown as A2uiMessage[]);
    setPrimaryActionSlot(adapted.primaryActionSlot);
    setHostActionSlotDiagnostics(adapted.diagnostics);
    setSurface(processor.model.getSurface(surfaceId) ?? null);
  }

  function chooseExperiment(nextExperiment: Experiment) {
    if (nextExperiment === experiment) {
      return;
    }

    clearSurfaces();
    setExperiment(nextExperiment);
    setPrompt(experimentConfigs[nextExperiment].defaultPrompt);
    setStatus('idle');
    setError(null);
    setRenderError(null);
    setActionLog([]);
    setResponse(null);
    setResponsePrompt(null);
    setStylePreview(null);
    setStylePreviewError(null);
    setStylePreviewStatus(ajkitMcpEnabled ? 'loading' : 'baseline-disabled');
    setRestaurantDataset(null);
    setRestaurantDatasetError(null);
    setRestaurantDatasetStatus(nextExperiment === 'restaurant' ? 'loading' : 'idle');
  }

  function toggleRailSection(section: RailSectionKey) {
    setRailSections((current) => ({
      ...current,
      [section]: !current[section],
    }));
  }

  function providerRequestPayload() {
    return {
      llmProvider,
      codexModel,
      lmStudioModel,
      codexReasoningEffort,
      lmStudioReasoningEffort,
    };
  }

  async function loadProviderCatalogs() {
    await Promise.all([
      loadProviderCatalog('/api/codex/models', 'codex-cli'),
      loadProviderCatalog('/api/lmstudio/models', 'lmstudio'),
    ]);
  }

  async function loadProviderCatalog(endpoint: string, provider: LlmProvider) {
    setProviderCatalogStatus((current) => ({ ...current, [provider]: 'loading' }));

    try {
      const apiResponse = await fetch(endpoint);
      const payload = (await apiResponse.json()) as ProviderCatalogResponse;
      const models = payload.models?.length
        ? payload.models
        : [fallbackProviderModel(provider, payload.selectedModel)];

      if (provider === 'codex-cli') {
        setCodexModels(models);
        setCodexModel((current) => current || payload.selectedModel || models[0]?.id || 'gpt-5.5');
        setCodexReasoningEffort((current) =>
          current || payload.selectedReasoningEffort || models[0]?.defaultReasoningEffort || 'medium',
        );
      } else {
        setLmStudioModels(models);
        setLmStudioModel((current) =>
          current || payload.selectedModel || models[0]?.id || 'google/gemma-4-e2b',
        );
        setLmStudioReasoningEffort((current) =>
          current || payload.selectedReasoningEffort || models[0]?.defaultReasoningEffort || 'provider-default',
        );
      }

      setProviderCatalogStatus((current) => ({
        ...current,
        [provider]: payload.status === 'ready' ? 'ready' : 'unavailable',
      }));
      setProviderCatalogWarnings((current) => ({
        ...current,
        [provider]: payload.warning ?? null,
      }));
    } catch (caught) {
      const fallbackModel = provider === 'codex-cli' ? codexModel : lmStudioModel;
      if (provider === 'codex-cli') {
        setCodexModels([fallbackProviderModel(provider, fallbackModel)]);
      } else {
        setLmStudioModels([fallbackProviderModel(provider, fallbackModel)]);
      }
      setProviderCatalogStatus((current) => ({ ...current, [provider]: 'unavailable' }));
      setProviderCatalogWarnings((current) => ({ ...current, [provider]: (caught as Error).message }));
    }
  }

  function fallbackProviderModel(provider: LlmProvider, model: string): ProviderModelOption {
    return {
      id: model,
      name: model,
      provider,
      source: 'fallback',
      defaultReasoningEffort: provider === 'codex-cli' ? 'medium' : 'provider-default',
      reasoningOptions: provider === 'codex-cli' ? codexReasoningFallback : lmStudioReasoningFallback,
    };
  }

  function chooseCodexModel(nextModel: string) {
    setCodexModel(nextModel);
    const catalog = reasoningOptionsForModel(codexModels, nextModel, 'codex-cli');
    setCodexReasoningEffort(catalog.defaultReasoningEffort);
  }

  function chooseLmStudioModel(nextModel: string) {
    setLmStudioModel(nextModel);
    const catalog = reasoningOptionsForModel(lmStudioModels, nextModel, 'lmstudio');
    setLmStudioReasoningEffort(catalog.defaultReasoningEffort);
  }

  async function loadInspectorUi(surface: GenerationProfileSurface, source: ProfileSource) {
    const loadId = inspectorLoadIdRef.current + 1;
    inspectorLoadIdRef.current = loadId;
    const startedAt = performance.now();

    setStatus('loading');
    setError(null);
    setRenderError(null);
    setActionLog([]);
    setResponsePrompt(null);
    clearSurfaces();

    try {
      const apiResponse = await fetch(
        `/api/dev/generation-profile?surface=${encodeURIComponent(surface)}&source=${encodeURIComponent(source)}`,
      );
      const payload = (await apiResponse.json()) as GenerationProfileApiResponse | { error?: string };

      if (!apiResponse.ok || !('profile' in payload)) {
        throw new Error(('error' in payload && payload.error) || 'Failed to load generation profile.');
      }

      if (loadId !== inspectorLoadIdRef.current) {
        return;
      }

      const fixture = inspectorFixtures[payload.surface];
      const validation = {
        intent: validateIntentAgainstProfile(fixture.intent, payload.profile),
        messages: validateMessagesAgainstProfile(fixture.messages, payload.profile),
      };

      processHostAdaptedMessages({
        a2uiMessages: fixture.messages,
        surfaceId: fixture.surfaceId,
        hostExperiment: payload.surface,
      });
      setResponse({
        experiment: 'a2ui-inspector',
        intent: fixture.intent,
        a2uiMessages: fixture.messages,
        profileValidation: validation,
        profileProvenance: payload.profile.provenance,
        profileSource: payload.source,
        profileSurface: payload.surface,
        profileMetadata: payload.metadata,
        profileVisualRules: payload.profile.visual_rules,
        profileUsedForGeneration: true,
        metrics: {
          latencyMs: performance.now() - startedAt,
          model: `local AJKit generation profile (${source})`,
        },
      });
      setStatus('success');
    } catch (caught) {
      if (loadId !== inspectorLoadIdRef.current) {
        return;
      }
      setError((caught as Error).message);
      setStatus('error');
    }
  }

  async function loadRestaurantDataset() {
    const loadId = restaurantDatasetLoadIdRef.current + 1;
    restaurantDatasetLoadIdRef.current = loadId;

    setRestaurantDatasetStatus('loading');
    setRestaurantDataset(null);
    setRestaurantDatasetError(null);

    try {
      const apiResponse = await fetch('/api/datasets/restaurant?city=SF');
      const payload = (await apiResponse.json()) as RestaurantDatasetResponse;

      if (loadId !== restaurantDatasetLoadIdRef.current) {
        return;
      }

      if (!apiResponse.ok || payload.status !== 'ready') {
        setRestaurantDataset(payload);
        setRestaurantDatasetError(payload.error ?? 'Restaurant dataset is unavailable.');
        setRestaurantDatasetStatus('unavailable');
        return;
      }

      setRestaurantDataset(payload);
      setRestaurantDatasetError(null);
      setRestaurantDatasetStatus('ready');
    } catch (caught) {
      if (loadId !== restaurantDatasetLoadIdRef.current) {
        return;
      }
      setRestaurantDataset(null);
      setRestaurantDatasetError((caught as Error).message);
      setRestaurantDatasetStatus('unavailable');
    }
  }

  async function loadStylePreview(requestExperiment: Experiment) {
    const loadId = stylePreviewLoadIdRef.current + 1;
    stylePreviewLoadIdRef.current = loadId;

    setStylePreviewStatus('loading');
    setStylePreview(null);
    setStylePreviewError(null);

    try {
      const apiResponse = await fetch('/api/ajkit/style-preview', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          experiment: requestExperiment,
          ...providerRequestPayload(),
        }),
      });
      const payload = await apiResponse.json();

      if (loadId !== stylePreviewLoadIdRef.current) {
        return;
      }

      if (!apiResponse.ok) {
        setStylePreview(null);
        setStylePreviewError(payload.error ?? 'AJKit style preview is unavailable.');
        setStylePreviewStatus('unavailable');
        return;
      }

      const preview = payload as StylePreviewResponse;
      setStylePreview(preview);
      setStylePreviewError(null);
      setStylePreviewStatus(
        preview.visualDirective || preview.experienceDirective ? 'applied' : 'unavailable',
      );
    } catch (caught) {
      if (loadId !== stylePreviewLoadIdRef.current) {
        return;
      }
      setStylePreview(null);
      setStylePreviewError((caught as Error).message);
      setStylePreviewStatus('unavailable');
    }
  }

  async function generateUi() {
    if (devInspectorEnabled) {
      loadInspectorUi(inspectorSurface, inspectorSource);
      return;
    }

    if (experiment === 'restaurant' && restaurantDatasetStatus !== 'ready') {
      setStatus('error');
      setError(
        restaurantDatasetStatus === 'loading'
          ? 'Restaurant dataset is still loading.'
          : restaurantDatasetError ?? 'Restaurant dataset is unavailable.',
      );
      return;
    }

    await requestGeneratedUi({
      requestPrompt: prompt,
      requestExperiment: experiment,
      clearBeforeRequest: true,
      responsePromptForSuccess: prompt,
    });
  }

  async function requestGeneratedUi({
    requestPrompt,
    requestExperiment,
    actionContext,
    clearBeforeRequest,
    responsePromptForSuccess,
  }: {
    requestPrompt: string;
    requestExperiment: Experiment;
    actionContext?: Record<string, unknown>;
    clearBeforeRequest: boolean;
    responsePromptForSuccess: string;
  }) {
    setStatus('loading');
    setError(null);
    setRenderError(null);

    if (clearBeforeRequest) {
      clearSurfaces();
      setResponse(null);
      setResponsePrompt(null);
    }

    try {
      const apiResponse = await fetch('/api/generate-ui', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          prompt: requestPrompt,
          experiment: requestExperiment,
          ajkitMcpEnabled,
          ...providerRequestPayload(),
          ...(actionContext ? { actionContext } : {}),
        }),
      });
      const payload = await apiResponse.json();

      if (!apiResponse.ok) {
        const details =
          payload.profileRepair?.status === 'failed' ? ` (${payload.profileRepair.issueCount} AJKit issue(s))` : '';
        throw new Error(`${payload.error ?? 'The local generator returned an error.'}${details}`);
      }

      const generated = payload as GenerateUiResponse;
      if (!clearBeforeRequest) {
        clearSurfaces();
      }
      processHostAdaptedMessages({
        a2uiMessages: generated.a2uiMessages,
        surfaceId: experimentConfigs[requestExperiment].surfaceId,
        hostExperiment: requestExperiment,
      });
      setResponse(generated);
      setResponsePrompt(responsePromptForSuccess);
      setStatus('success');
    } catch (caught) {
      setError((caught as Error).message);
      setStatus('error');
    }
  }

  function handleGeneratedAction(action: A2uiClientAction) {
    setActionLog((existing) => [action, ...existing].slice(0, 8));

    if (devInspectorEnabled || status === 'loading' || !response || response.experiment === 'a2ui-inspector') {
      return;
    }

    const originalPrompt = responsePrompt ?? prompt;
    const continuationPrompt = buildActionContinuationPrompt({
      surfaceLabel: activeExperiment.label,
      experiment,
      originalPrompt,
      currentIntent: response.intent,
      action,
    });

    void requestGeneratedUi({
      requestPrompt: continuationPrompt,
      requestExperiment: experiment,
      actionContext: {
        ...(readActionContext(action.context) ?? {}),
        __a2uiAction: {
          name: action.name,
          sourceComponentId: action.sourceComponentId,
          surfaceId: action.surfaceId,
        },
      },
      clearBeforeRequest: false,
      responsePromptForSuccess: originalPrompt,
    });
  }

  handleGeneratedActionRef.current = handleGeneratedAction;

  const profileValidationStatus = response?.profileValidation
    ? response.profileValidation.intent.status === 'pass' && response.profileValidation.messages.status === 'pass'
      ? 'profile pass'
      : 'profile fail'
    : null;
  const schemaState = status === 'error' ? 'failed' : profileValidationStatus ?? (response ? 'valid intent' : 'waiting');
  const renderState = renderError ? 'render failed' : surface ? 'surface ready' : status === 'loading' ? 'rendering' : 'waiting';
  const diagnosticsLabel = devInspectorEnabled ? 'View' : 'Experiment';
  const diagnosticsValue = devInspectorEnabled ? 'A2UI Generation Profile Inspector' : response?.experiment ?? experiment;
  const providerValue = response?.llmProvider ?? llmProvider;
  const modelValue = response?.llmModel ?? response?.metrics.model ?? (devInspectorEnabled ? `local AJKit generation profile (${inspectorSource})` : activeModel);
  const reasoningValue =
    response?.llmReasoningEffort ??
    response?.metrics.reasoningEffort ??
    stylePreview?.llmReasoningEffort ??
    activeReasoningEffort;
  const shouldShowProfileDiagnostics = devInspectorEnabled || Boolean(response?.profileSource);
  const profileExporter =
    typeof response?.profileProvenance?.exported_by === 'string' ? response.profileProvenance.exported_by : null;
  const profileFetchedAt = response?.profileMetadata?.fetchedAt
    ? new Date(response.profileMetadata.fetchedAt).toLocaleTimeString()
    : null;
  const generatedExperienceDirective = response?.experienceDirective ?? null;
  const generatedVisualDirective = response?.visualDirective ?? experienceDirectiveToVisualDirective(generatedExperienceDirective);
  const effectiveStylePreviewStatus: StylePreviewStatus =
    !devInspectorEnabled && !ajkitMcpEnabled ? 'baseline-disabled' : stylePreviewStatus;
  const previewExperienceDirective = ajkitMcpEnabled ? stylePreview?.experienceDirective ?? null : null;
  const previewVisualDirective = ajkitMcpEnabled
    ? stylePreview?.visualDirective ?? experienceDirectiveToVisualDirective(previewExperienceDirective)
    : null;
  const experienceDirective = generatedExperienceDirective ?? previewExperienceDirective;
  const visualDirective = generatedVisualDirective ?? previewVisualDirective;
  const visualProfileId = visualDirective?.visual_profile_id ?? null;
  const authorityPacket = response?.authorityPacket ?? (ajkitMcpEnabled ? stylePreview?.authorityPacket : null) ?? null;
  const latencyTarget = response?.latencyTarget ?? null;
  const continuationCoherence = response?.continuationCoherence ?? null;
  const continuationNotice =
    continuationCoherence?.status === 'recovered-redacted' ? continuationCoherence.userMessage ?? null : null;
  const directiveMode = generatedExperienceDirective
    ? generatedExperienceDirective.provenance.model_provider === 'fallback'
      ? 'fallback'
      : 'model-directed'
    : null;
  const previewDirectiveMode = previewExperienceDirective
    ? previewExperienceDirective.provenance.model_provider === 'fallback'
      ? 'fallback'
      : 'model-directed'
    : null;
  const effectiveDirectiveMode = directiveMode ?? previewDirectiveMode;
  const stylePreviewWarnings = ajkitMcpEnabled ? stylePreview?.warnings ?? [] : [];
  const stylePreviewTransport = ajkitMcpEnabled
    ? stylePreview?.experienceDirectiveMetadata?.transport ?? stylePreview?.visualDirectiveMetadata?.transport
    : undefined;
  const proofSummary = createProofSummary({
    ajkitMcpEnabled: response?.ajkitMcpEnabled ?? ajkitMcpEnabled,
    profileValidationStatus,
    transport: response?.profileMetadata?.transport,
    directiveMode,
    directiveTransport: response?.experienceDirectiveMetadata?.transport,
    authorityPacket,
    warnings: response?.warnings ?? [],
    stylePreviewStatus: effectiveStylePreviewStatus,
    stylePreviewTransport,
    stylePreviewWarnings,
  });
  const hasGeneratedVisualDirective = Boolean(generatedVisualDirective && profileValidationStatus === 'profile pass');
  const hasPreviewVisualDirective = !response && ajkitMcpEnabled && effectiveStylePreviewStatus === 'applied' && Boolean(previewVisualDirective);
  const hasVisualDirective = hasGeneratedVisualDirective || hasPreviewVisualDirective;
  const surfaceHostMode = devInspectorEnabled ? inspectorSurface : experiment;
  const a2uiSurfaceStyle = (
    hasVisualDirective ? visualDirectiveToCssVariables(experienceDirective ?? visualDirective) : undefined
  ) as CSSProperties | undefined;
  const surfaceFrameClassName = [
    'surface-frame',
    hasVisualDirective ? 'mobile-hosted' : '',
    response?.profileValidation && profileValidationStatus !== 'profile pass' ? 'profile-failed' : '',
  ]
    .filter(Boolean)
    .join(' ');
  const hasPrimaryActionSlot = Boolean(surface && primaryActionSlot?.actions.length);
  const a2uiMobileDeviceClassName = [
    'a2ui-mobile-device',
    hasVisualDirective ? 'visual-directed' : '',
    hasPrimaryActionSlot ? 'has-action-slot' : '',
  ]
    .filter(Boolean)
    .join(' ');
  const a2uiMobileFrameClassName = [
    'a2ui-mobile-frame',
    hasVisualDirective ? 'visual-directed' : '',
    hasPreviewVisualDirective ? 'style-previewed' : '',
    hasPrimaryActionSlot ? 'has-action-slot' : '',
  ]
    .filter(Boolean)
    .join(' ');
  const stylePreviewLabel = formatStylePreviewStatus({
    status: effectiveStylePreviewStatus,
    transport: stylePreviewTransport,
    error: stylePreviewError,
    warnings: stylePreviewWarnings,
  });
  const effectiveRestaurantDataset = response?.restaurantDataset ?? restaurantDataset;
  const effectiveRestaurantDatasetStatus = response?.restaurantDataset?.status ?? restaurantDatasetStatus;
  const restaurantDatasetLabel = formatRestaurantDatasetStatus({
    status: effectiveRestaurantDatasetStatus === 'ready' ? 'ready' : effectiveRestaurantDatasetStatus,
    dataset: effectiveRestaurantDataset,
    error: response?.restaurantDataset?.error ?? restaurantDatasetError,
  });
  const shouldShowRestaurantDatasetDiagnostics =
    !devInspectorEnabled && (experiment === 'restaurant' || response?.experiment === 'restaurant');
  const shouldShowStylePreviewDiagnostics = !devInspectorEnabled && Boolean(stylePreview);

  return (
    <main className="app-shell">
      <section className="workspace">
        <div className="composer">
          {devInspectorEnabled ? (
            <div className="inspector-heading">
              <span>Internal inspector</span>
              <h1>A2UI Generation Profile Inspector</h1>
              <p>Renders the selected product surface compiled from intent and checked against an AJKit generation profile.</p>
              <div className="inspector-controls">
                <div className="inspector-control-group">
                  <span className="inspector-control-label">Surface</span>
                  <div className="inspector-switch" aria-label="Inspector surface">
                    {productExperiments.map((option) => (
                      <button
                        key={option}
                        type="button"
                        className={option === inspectorSurface ? 'mode-option active' : 'mode-option'}
                        onClick={() => setInspectorSurface(option)}
                        disabled={status === 'loading'}
                      >
                        {experimentConfigs[option].label}
                      </button>
                    ))}
                  </div>
                </div>
                <div className="inspector-control-group">
                  <span className="inspector-control-label">Source</span>
                  <div className="source-switch" aria-label="Profile source">
                    {profileSources.map((option) => (
                      <button
                        key={option}
                        type="button"
                        className={option === inspectorSource ? 'mode-option active' : 'mode-option'}
                        onClick={() => setInspectorSource(option)}
                        disabled={status === 'loading'}
                      >
                        {option === 'fixture' ? 'Fixture' : 'Live'}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </div>
          ) : (
            <div className="prompt-mode-row">
              <div className="prompt-control">
                <label htmlFor="prompt">{activeExperiment.promptLabel}</label>
                <textarea
                  id="prompt"
                  value={prompt}
                  onChange={(event) => setPrompt(event.target.value)}
                  rows={2}
                />
              </div>
              <div className="mode-select-control">
                <label className="mode-select-label" htmlFor="experiment-select">
                  Mode
                </label>
                <select
                  id="experiment-select"
                  className="mode-select"
                  aria-label="Experiment mode"
                  value={experiment}
                  onChange={(event) => chooseExperiment(event.target.value as Experiment)}
                  disabled={status === 'loading'}
                >
                  {productExperiments.map((option) => (
                    <option key={option} value={option}>
                      {experimentConfigs[option].label}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          )}
          <div className="toolbar">
            <div className="toolbar-actions">
              <button
                type="button"
                onClick={generateUi}
                disabled={status === 'loading' || (!devInspectorEnabled && experiment === 'restaurant' && restaurantDatasetStatus === 'loading')}
              >
                {status === 'loading' ? 'Generating...' : devInspectorEnabled ? 'Reload inspector' : 'Generate'}
              </button>
              {!devInspectorEnabled && (
                <label className="toolbar-toggle">
                  <input
                    type="checkbox"
                    checked={ajkitMcpEnabled}
                    onChange={(event) => setAjkitMcpEnabled(event.target.checked)}
                    disabled={status === 'loading'}
                  />
                  <span>AJKit MCP{ajkitMcpEnabled ? '' : ' baseline off'}</span>
                </label>
              )}
              {!devInspectorEnabled && (
                <button
                  type="button"
                  className="toolbar-secondary-button"
                  onClick={() => setProviderDrawerOpen(true)}
                  disabled={status === 'loading'}
                  aria-haspopup="dialog"
                >
                  Provider
                </button>
              )}
              <span>
                {response ? formatLatency(response.metrics.latencyMs) : `${providerLabel} / ${activeModel} / ${activeReasoningLabel}`}
              </span>
            </div>
          </div>
          {continuationNotice && <p className="notice-text">{continuationNotice}</p>}
          {error && <p className="error-text">{error}</p>}
        </div>

        <div className="render-area">
          <div className={surfaceFrameClassName} data-a2ui-host-mode={surfaceHostMode}>
            <div className={a2uiMobileDeviceClassName} aria-label="Mobile A2UI preview" style={a2uiSurfaceStyle}>
              <div
                className={a2uiMobileFrameClassName}
                data-a2ui-visual-profile={visualProfileId ?? undefined}
                data-a2ui-density={experienceDirective?.layout.density ?? undefined}
                data-a2ui-grouping={experienceDirective?.layout.repeated_entity_presentation ?? undefined}
                data-a2ui-priority-sections={experienceDirective?.layout.priority_sections.join(',') || undefined}
                data-a2ui-tone={experienceDirective?.content.tone ?? undefined}
                data-a2ui-directive-mode={effectiveDirectiveMode ?? undefined}
                data-a2ui-directive-rationale={experienceDirective?.rationale[0] ?? undefined}
                data-a2ui-experience-transport={response?.experienceDirectiveMetadata?.transport ?? stylePreviewTransport ?? undefined}
                data-a2ui-style-preview-status={!response ? effectiveStylePreviewStatus : undefined}
                data-a2ui-continuation-coherence={continuationCoherence?.status ?? undefined}
                data-a2ui-continuation-repair-attempts={continuationCoherence?.repairAttempts ?? undefined}
                data-a2ui-continuation-suppressed-paths={continuationCoherence?.suppressedPaths.join(',') || undefined}
              >
                <div className="a2ui-mobile-scrollport">
                  {surface ? (
                    <RenderBoundary
                      resetKey={`${response?.experiment ?? experiment}:${response?.metrics.latencyMs ?? 0}`}
                      onError={(message) => setRenderError(message)}
                    >
                      <A2uiSurface surface={surface} />
                    </RenderBoundary>
                  ) : (
                    <div className="empty-state">
                      <strong>A2UI surface</strong>
                      <span>
                        {devInspectorEnabled ? 'Load the AJKit generation profile inspector.' : activeExperiment.emptyState}
                      </span>
                    </div>
                  )}
                </div>
              </div>
              {surface && primaryActionSlot && (
                <MobileActionSlot surface={surface} actionSlot={primaryActionSlot} />
              )}
            </div>
          </div>
        </div>
      </section>

      <aside className="right-rail" aria-label="Action log and diagnostics">
        <section className={railSections.actionLog ? 'action-log rail-panel' : 'action-log rail-panel collapsed'} aria-label="Action log">
          <button
            type="button"
            className="panel-toggle"
            aria-expanded={railSections.actionLog}
            aria-controls="action-log-panel-body"
            onClick={() => toggleRailSection('actionLog')}
          >
            <div className="panel-heading">
              <h2>Action Log</h2>
              <span>
                {actionLog.length} {actionLog.length === 1 ? 'event' : 'events'}
              </span>
            </div>
            <span className="panel-toggle-icon" aria-hidden="true">
              {railSections.actionLog ? 'v' : '>'}
            </span>
          </button>
          {railSections.actionLog && (
            <div id="action-log-panel-body">
              {actionLog.length === 0 ? (
                <p className="muted">Click a generated action to capture an A2UI client event.</p>
              ) : (
                <ul>
                  {actionLog.map((action) => (
                    <li key={`${action.timestamp}-${action.sourceComponentId}`}>
                      <strong>{action.name}</strong>
                      <code>{action.sourceComponentId}</code>
                      <small>{new Date(action.timestamp).toLocaleTimeString()}</small>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
        </section>

        <section className={railSections.diagnostics ? 'diagnostics rail-panel' : 'diagnostics rail-panel collapsed'} aria-label="Diagnostics">
          <button
            type="button"
            className="panel-toggle"
            aria-expanded={railSections.diagnostics}
            aria-controls="diagnostics-panel-body"
            onClick={() => toggleRailSection('diagnostics')}
          >
            <div className="panel-heading">
              <h2>Diagnostics</h2>
              <span>{status}</span>
            </div>
            <span className="panel-toggle-icon" aria-hidden="true">
              {railSections.diagnostics ? 'v' : '>'}
            </span>
          </button>
          {railSections.diagnostics && (
            <div id="diagnostics-panel-body" className="panel-body">
              <div className={proofSummary.level === 'warning' ? 'proof-summary warning' : 'proof-summary'}>
                <strong>{proofSummary.title}</strong>
                <span>{proofSummary.detail}</span>
              </div>
              <dl>
                <div>
                  <dt>{diagnosticsLabel}</dt>
                  <dd>{diagnosticsValue}</dd>
                </div>
                {!devInspectorEnabled && (
                  <div>
                    <dt>Provider</dt>
                    <dd>{providerValue === 'codex-cli' ? 'Codex CLI' : 'LM Studio'}</dd>
                  </div>
                )}
                <div>
                  <dt>Model</dt>
                  <dd>{modelValue}</dd>
                </div>
                {!devInspectorEnabled && (
                  <div>
                    <dt>Thinking</dt>
                    <dd>{reasoningValue}</dd>
                  </div>
                )}
                <div>
                  <dt>Schema</dt>
                  <dd>{schemaState}</dd>
                </div>
                <div>
                  <dt>Render</dt>
                  <dd>{renderState}</dd>
                </div>
                {shouldShowRestaurantDatasetDiagnostics && (
                  <>
                    <div>
                      <dt>Dataset</dt>
                      <dd>{restaurantDatasetLabel}</dd>
                    </div>
                    {effectiveRestaurantDataset?.city && (
                      <div>
                        <dt>Dataset city</dt>
                        <dd>{effectiveRestaurantDataset.city}</dd>
                      </div>
                    )}
                    {effectiveRestaurantDataset?.endpoint && (
                      <div>
                        <dt>Dataset endpoint</dt>
                        <dd>{effectiveRestaurantDataset.endpoint}</dd>
                      </div>
                    )}
                    {effectiveRestaurantDataset?.sourceRecordCount !== undefined && (
                      <div>
                        <dt>Dataset records</dt>
                        <dd>
                          {effectiveRestaurantDataset.recordCount ?? 0} / {effectiveRestaurantDataset.sourceRecordCount}
                        </dd>
                      </div>
                    )}
                    {effectiveRestaurantDataset?.latencyMs !== undefined && (
                      <div>
                        <dt>Dataset latency</dt>
                        <dd>{Math.round(effectiveRestaurantDataset.latencyMs)}ms</dd>
                      </div>
                    )}
                  </>
                )}
                {hostActionSlotDiagnostics && (
                  <div>
                    <dt>Host actions</dt>
                    <dd>
                      {hostActionSlotDiagnostics.adapted
                        ? `${hostActionSlotDiagnostics.actionCount} in mobile slot`
                        : hostActionSlotDiagnostics.reason ?? 'inline'}
                    </dd>
                  </div>
                )}
                {error && (
                  <div>
                    <dt>Error</dt>
                    <dd>{error}</dd>
                  </div>
                )}
                {!devInspectorEnabled && (
                  <div>
                    <dt>AJKit MCP</dt>
                    <dd>{response?.ajkitMcpEnabled ?? ajkitMcpEnabled ? 'enabled' : 'baseline disabled'}</dd>
                  </div>
                )}
                {!devInspectorEnabled && (
                  <div>
                    <dt>Style preview</dt>
                    <dd>{stylePreviewLabel}</dd>
                  </div>
                )}
                {!devInspectorEnabled && stylePreviewWarnings.length > 0 && !response?.warnings?.length && (
                  <div>
                    <dt>Preview warnings</dt>
                    <dd>{stylePreviewWarnings.length}</dd>
                  </div>
                )}
                {shouldShowProfileDiagnostics && (
                  <>
                    <div>
                      <dt>Surface</dt>
                      <dd>{response?.profileSurface ?? inspectorSurface}</dd>
                    </div>
                    <div>
                      <dt>Source</dt>
                      <dd>{response?.profileSource ?? (devInspectorEnabled ? inspectorSource : 'none')}</dd>
                    </div>
                    <div>
                      <dt>Transport</dt>
                      <dd>
                        {response?.profileMetadata?.transport ??
                          (devInspectorEnabled ? (inspectorSource === 'live' ? 'waiting' : 'fixture') : 'none')}
                      </dd>
                    </div>
                    {response?.profileMetadata?.profileId && (
                      <div>
                        <dt>Profile ID</dt>
                        <dd>{response.profileMetadata.profileId}</dd>
                      </div>
                    )}
                    {visualProfileId && (
                      <div>
                        <dt>Visual profile</dt>
                        <dd>{visualProfileId}</dd>
                      </div>
                    )}
                    {response?.visualDirectiveMetadata?.transport && (
                      <div>
                        <dt>Visual transport</dt>
                        <dd>{response.visualDirectiveMetadata.transport}</dd>
                      </div>
                    )}
                    {response?.experienceDirectiveMetadata?.transport && (
                      <div>
                        <dt>Directive transport</dt>
                        <dd>{response.experienceDirectiveMetadata.transport}</dd>
                      </div>
                    )}
                    {directiveMode && (
                      <div>
                        <dt>Directive</dt>
                        <dd>{directiveMode}</dd>
                      </div>
                    )}
                    {authorityPacket && (
                      <div>
                        <dt>Authority</dt>
                        <dd>{authorityPacket.validation.status} / {authorityPacket.directive.provider}</dd>
                      </div>
                    )}
                    {latencyTarget && (
                      <div>
                        <dt>Latency target</dt>
                        <dd>
                          {latencyTarget.status} ({formatLatency(latencyTarget.actualMs)} / {formatLatency(latencyTarget.targetMs)})
                        </dd>
                      </div>
                    )}
                    {response?.experienceDirectiveMetadata?.fallbackReason && (
                      <div>
                        <dt>Fallback</dt>
                        <dd>{response.experienceDirectiveMetadata.fallbackReason}</dd>
                      </div>
                    )}
                    {response?.warnings?.length ? (
                      <div>
                        <dt>Warnings</dt>
                        <dd>{response.warnings.length}</dd>
                      </div>
                    ) : null}
                    {response?.experienceDirective?.layout.density && (
                      <div>
                        <dt>Density</dt>
                        <dd>{response.experienceDirective.layout.density}</dd>
                      </div>
                    )}
                    {response?.experienceDirective?.content.tone && (
                      <div>
                        <dt>Tone</dt>
                        <dd>{response.experienceDirective.content.tone}</dd>
                      </div>
                    )}
                    {response?.experienceDirective?.rationale[0] && (
                      <div>
                        <dt>Directive rationale</dt>
                        <dd>{response.experienceDirective.rationale[0]}</dd>
                      </div>
                    )}
                    {response?.visualSignals && (
                      <div>
                        <dt>Visual signals</dt>
                        <dd>{response.visualSignals.length}</dd>
                      </div>
                    )}
                    {response?.profileRepair && (
                      <div>
                        <dt>Profile repair</dt>
                        <dd>{response.profileRepair.status}</dd>
                      </div>
                    )}
                    {response?.continuationCoherence && (
                      <div>
                        <dt>Continuation</dt>
                        <dd>
                          {response.continuationCoherence.status === 'recovered-redacted'
                            ? 'recovered'
                            : response.continuationCoherence.status}
                        </dd>
                      </div>
                    )}
                    {response?.continuationCoherence?.repairAttempts ? (
                      <div>
                        <dt>Continuation repair</dt>
                        <dd>{response.continuationCoherence.repairAttempts}</dd>
                      </div>
                    ) : null}
                    {profileFetchedAt && (
                      <div>
                        <dt>Fetched</dt>
                        <dd>{profileFetchedAt}</dd>
                      </div>
                    )}
                    {response?.profileMetadata?.endpoint && (
                      <div>
                        <dt>Endpoint</dt>
                        <dd>{response.profileMetadata.endpoint}</dd>
                      </div>
                    )}
                    {profileExporter && (
                      <div>
                        <dt>Exported by</dt>
                        <dd>{profileExporter}</dd>
                      </div>
                    )}
                  </>
                )}
              </dl>
              {shouldShowProfileDiagnostics && (
                <>
                  <details open>
                    <summary>Profile validation</summary>
                    <pre>{JSON.stringify(response?.profileValidation ?? null, null, 2)}</pre>
                  </details>
                  <details>
                    <summary>Profile provenance</summary>
                    <pre>{JSON.stringify(response?.profileProvenance ?? null, null, 2)}</pre>
                  </details>
                  <details>
                    <summary>Profile metadata</summary>
                    <pre>{JSON.stringify(response?.profileMetadata ?? null, null, 2)}</pre>
                  </details>
                  <details open>
                    <summary>AJKit authority packet</summary>
                    <pre>{JSON.stringify(response?.authorityPacket ?? null, null, 2)}</pre>
                  </details>
                  <details>
                    <summary>Experience directive</summary>
                    <pre>{JSON.stringify(response?.experienceDirective ?? null, null, 2)}</pre>
                  </details>
                  <details>
                    <summary>Visual directive</summary>
                    <pre>{JSON.stringify(visualDirective ?? null, null, 2)}</pre>
                  </details>
                  <details>
                    <summary>Visual signals</summary>
                    <pre>{JSON.stringify(response?.visualSignals ?? [], null, 2)}</pre>
                  </details>
                </>
              )}
              {shouldShowStylePreviewDiagnostics && (
                <>
                  <details>
                    <summary>Style preview authority</summary>
                    <pre>{JSON.stringify(stylePreview?.authorityPacket ?? null, null, 2)}</pre>
                  </details>
                  <details>
                    <summary>Style preview directive</summary>
                    <pre>{JSON.stringify(stylePreview?.experienceDirective ?? null, null, 2)}</pre>
                  </details>
                  <details>
                    <summary>Style preview tokens</summary>
                    <pre>{JSON.stringify(previewVisualDirective ?? null, null, 2)}</pre>
                  </details>
                </>
              )}
              {response?.warnings?.length ? (
                <details open>
                  <summary>Warnings</summary>
                  <pre>{JSON.stringify(response.warnings, null, 2)}</pre>
                </details>
              ) : null}
              {!response?.warnings?.length && stylePreviewWarnings.length ? (
                <details open>
                  <summary>Preview warnings</summary>
                  <pre>{JSON.stringify(stylePreviewWarnings, null, 2)}</pre>
                </details>
              ) : null}
              {response?.metrics.stages && (
                <details>
                  <summary>Stage timings</summary>
                  <pre>{JSON.stringify(response.metrics.stages, null, 2)}</pre>
                </details>
              )}
              {!response?.metrics.stages && stylePreview?.metrics?.stages && (
                <details>
                  <summary>Style preview timings</summary>
                  <pre>{JSON.stringify(stylePreview.metrics.stages, null, 2)}</pre>
                </details>
              )}
              <details open>
                <summary>Intent JSON</summary>
                <pre>{JSON.stringify(response?.intent ?? null, null, 2)}</pre>
              </details>
              <details>
                <summary>A2UI messages</summary>
                <pre>{JSON.stringify(response?.a2uiMessages ?? [], null, 2)}</pre>
              </details>
            </div>
          )}
        </section>
      </aside>
      {!devInspectorEnabled && providerDrawerOpen && (
        <div className="drawer-layer" role="presentation" onMouseDown={() => setProviderDrawerOpen(false)}>
          <section
            className="provider-drawer"
            role="dialog"
            aria-modal="true"
            aria-label="Provider settings"
            onMouseDown={(event) => event.stopPropagation()}
          >
            <div className="drawer-heading">
              <div>
                <span>LLM provider</span>
                <h2>Provider Settings</h2>
              </div>
              <button
                type="button"
                className="drawer-close-button"
                onClick={() => setProviderDrawerOpen(false)}
                aria-label="Close provider settings"
              >
                x
              </button>
            </div>
            <div className="drawer-controls">
              <label htmlFor="provider-select">Provider</label>
              <select
                id="provider-select"
                value={llmProvider}
                onChange={(event) => setLlmProvider(event.target.value as LlmProvider)}
                disabled={status === 'loading'}
              >
                <option value="codex-cli">Codex CLI</option>
                <option value="lmstudio">LM Studio</option>
              </select>
              <button
                type="button"
                className="drawer-refresh-button"
                onClick={() => void loadProviderCatalogs()}
                disabled={status === 'loading'}
              >
                Refresh catalogs
              </button>
              <div className="provider-model-sections">
                {llmProvider === 'codex-cli' && (
                  <section className="provider-model-section active">
                    <div className="provider-model-heading">
                      <strong>Codex CLI</strong>
                      <span>{providerCatalogStatus['codex-cli']}</span>
                    </div>
                    <label htmlFor="codex-model-select">Model</label>
                    <select
                      id="codex-model-select"
                      value={codexModel}
                      onChange={(event) => chooseCodexModel(event.target.value)}
                      disabled={status === 'loading'}
                    >
                      {ensureModelOption(codexModels, codexModel, 'codex-cli').map((model) => (
                        <option key={model.id} value={model.id}>
                          {model.name}
                        </option>
                      ))}
                    </select>
                    <label htmlFor="codex-reasoning-select">Thinking</label>
                    <select
                      id="codex-reasoning-select"
                      value={codexReasoningEffort}
                      onChange={(event) => setCodexReasoningEffort(event.target.value)}
                      disabled={status === 'loading'}
                    >
                      {codexReasoningCatalog.options.map((option) => (
                        <option key={option.id} value={option.id}>
                          {option.label}
                          {option.default ? ' (default)' : ''}
                        </option>
                      ))}
                    </select>
                    <ul className="reasoning-option-list" aria-label="Codex thinking options">
                      {codexReasoningCatalog.options.map((option) => (
                        <li key={option.id}>
                          <strong>{option.label}</strong>
                          <span>{option.description ?? option.id}</span>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
                {llmProvider === 'lmstudio' && (
                  <section className="provider-model-section active">
                    <div className="provider-model-heading">
                      <strong>LM Studio</strong>
                      <span>{providerCatalogStatus.lmstudio}</span>
                    </div>
                    <label htmlFor="lmstudio-model-select">Model</label>
                    <select
                      id="lmstudio-model-select"
                      value={lmStudioModel}
                      onChange={(event) => chooseLmStudioModel(event.target.value)}
                      disabled={status === 'loading'}
                    >
                      {ensureModelOption(lmStudioModels, lmStudioModel, 'lmstudio').map((model) => (
                        <option key={model.id} value={model.id}>
                          {model.name}
                        </option>
                      ))}
                    </select>
                    <label htmlFor="lmstudio-reasoning-select">Thinking</label>
                    <select
                      id="lmstudio-reasoning-select"
                      value={lmStudioReasoningEffort}
                      onChange={(event) => setLmStudioReasoningEffort(event.target.value)}
                      disabled={status === 'loading' || lmStudioReasoningCatalog.options.length <= 1}
                    >
                      {lmStudioReasoningCatalog.options.map((option) => (
                        <option key={option.id} value={option.id}>
                          {option.label}
                          {option.default ? ' (default)' : ''}
                        </option>
                      ))}
                    </select>
                    <ul className="reasoning-option-list" aria-label="LM Studio thinking options">
                      {lmStudioReasoningCatalog.options.map((option) => (
                        <li key={option.id}>
                          <strong>{option.label}</strong>
                          <span>{option.description ?? option.id}</span>
                        </li>
                      ))}
                    </ul>
                  </section>
                )}
              </div>
            </div>
            <dl className="provider-status">
              <div>
                <dt>Status</dt>
                <dd>{activeProviderStatus}</dd>
              </div>
              <div>
                <dt>Selected model</dt>
                <dd>{activeModel}</dd>
              </div>
              <div>
                <dt>Selected thinking</dt>
                <dd>{activeReasoningLabel}</dd>
              </div>
              <div>
                <dt>Last latency</dt>
                <dd>{lastProviderLatency ? formatLatency(lastProviderLatency) : 'waiting'}</dd>
              </div>
            </dl>
            {activeProviderWarning && <p className="drawer-warning">{activeProviderWarning}</p>}
          </section>
        </div>
      )}
    </main>
  );
}

function MobileActionSlot({
  surface,
  actionSlot,
}: {
  surface: SurfaceModel<ReactComponentImplementation>;
  actionSlot: A2uiHostActionSlot;
}) {
  const slotRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const slot = slotRef.current;
    const device = slot?.closest<HTMLElement>('.a2ui-mobile-device');
    if (!slot || !device) {
      return;
    }

    const updateHeight = () => {
      device.style.setProperty('--a2ui-host-action-slot-height', `${Math.ceil(slot.getBoundingClientRect().height)}px`);
    };

    updateHeight();

    if (typeof ResizeObserver === 'undefined') {
      return () => {
        device.style.removeProperty('--a2ui-host-action-slot-height');
      };
    }

    const observer = new ResizeObserver(updateHeight);
    observer.observe(slot);

    return () => {
      observer.disconnect();
      device.style.removeProperty('--a2ui-host-action-slot-height');
    };
  }, [actionSlot]);

  return (
    <div
      ref={slotRef}
      className="a2ui-host-action-slot"
      data-a2ui-slot={actionSlot.kind}
      data-a2ui-source-component={actionSlot.sourceComponentId}
      aria-label="Primary actions"
    >
      {actionSlot.actions.map((action) => (
        <button
          key={action.sourceComponentId}
          type="button"
          className={action.variant === 'primary' ? 'primary' : 'secondary'}
          data-a2ui-source-component={action.sourceComponentId}
          onClick={() => {
            void surface.dispatchAction(resolveHostActionPayload(surface, action.payload), action.sourceComponentId);
          }}
        >
          {action.label}
        </button>
      ))}
    </div>
  );
}

function resolveHostActionPayload(
  surface: SurfaceModel<ReactComponentImplementation>,
  value: unknown,
): unknown {
  if (!value || typeof value !== 'object') {
    return value;
  }

  if (Array.isArray(value)) {
    return value.map((item) => resolveHostActionPayload(surface, item));
  }

  if ('path' in value && typeof value.path === 'string') {
    return surface.dataModel.get(value.path);
  }

  return Object.fromEntries(
    Object.entries(value).map(([key, entry]) => [key, resolveHostActionPayload(surface, entry)]),
  );
}

class RenderBoundary extends Component<
  { children: ReactNode; onError: (message: string) => void; resetKey: string },
  { error: Error | null }
> {
  state: { error: Error | null } = { error: null };

  static getDerivedStateFromError(error: Error) {
    return { error };
  }

  componentDidCatch(error: Error) {
    this.props.onError(error.message);
  }

  componentDidUpdate(previousProps: { resetKey: string }) {
    if (previousProps.resetKey !== this.props.resetKey && this.state.error) {
      this.setState({ error: null });
    }
  }

  render() {
    if (this.state.error) {
      return <p className="error-text">A2UI render failed: {this.state.error.message}</p>;
    }

    return this.props.children;
  }
}

function readActionContext(value: unknown): Record<string, unknown> | undefined {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown>
    : undefined;
}

function createProofSummary({
  ajkitMcpEnabled,
  profileValidationStatus,
  transport,
  directiveMode,
  directiveTransport,
  authorityPacket,
  warnings,
  stylePreviewStatus,
  stylePreviewTransport,
  stylePreviewWarnings,
}: {
  ajkitMcpEnabled: boolean;
  profileValidationStatus: string | null;
  transport?: string;
  directiveMode: string | null;
  directiveTransport?: string;
  authorityPacket?: A2uiAuthorityPacket | null;
  warnings: string[];
  stylePreviewStatus: StylePreviewStatus;
  stylePreviewTransport?: string;
  stylePreviewWarnings: string[];
}) {
  if (!ajkitMcpEnabled) {
    return {
      level: 'warning' as const,
      title: 'Baseline mode',
      detail: 'Live AJKit profile governance is disabled for this run.',
    };
  }

  if (profileValidationStatus !== 'profile pass' && stylePreviewWarnings.length > 0) {
    return {
      level: 'warning' as const,
      title: 'AJKit token preview warning',
      detail: stylePreviewWarnings[0],
    };
  }

  if (warnings.length > 0 || directiveMode === 'fallback' || directiveTransport === 'validated-neutral-fallback') {
    return {
      level: 'warning' as const,
      title: 'Governed with warnings',
      detail: warnings[0] ?? 'AJKit fell back to a validated neutral directive.',
    };
  }

  if (profileValidationStatus === 'profile pass') {
    return {
      level: 'success' as const,
      title: 'Governed path ready',
      detail: authorityPacket
        ? `Authority packet ${authorityPacket.validation.status}${transport ? ` via ${transport}` : ''}${directiveMode ? `, ${directiveMode} directive` : ''}.`
        : `Profile pass${transport ? ` via ${transport}` : ''}${directiveMode ? `, ${directiveMode} directive` : ''}.`,
    };
  }

  if (stylePreviewStatus === 'applied') {
    return {
      level: 'idle' as const,
      title: 'AJKit tokens applied',
      detail: `Style preview${stylePreviewTransport ? ` via ${stylePreviewTransport}` : ''}; generate to validate intent and A2UI messages.`,
    };
  }

  if (stylePreviewStatus === 'unavailable') {
    return {
      level: 'warning' as const,
      title: 'AJKit token preview unavailable',
      detail: 'Generate can still run; the idle A2UI surface is using neutral styling.',
    };
  }

  return {
    level: 'idle' as const,
    title: 'Awaiting proof',
    detail: 'Generate with AJKit MCP enabled to validate the governed A2UI path.',
  };
}

function formatStylePreviewStatus({
  status,
  transport,
  error,
  warnings,
}: {
  status: StylePreviewStatus;
  transport?: string;
  error?: string | null;
  warnings: string[];
}) {
  if (status === 'applied') {
    const warningSuffix = warnings.length > 0 ? ', warnings' : '';
    return `applied${transport ? ` via ${transport}` : ''}${warningSuffix}`;
  }

  if (status === 'loading') {
    return 'loading';
  }

  if (status === 'baseline-disabled') {
    return 'baseline disabled';
  }

  if (status === 'unavailable') {
    return error ? `unavailable: ${error}` : 'unavailable';
  }

  return 'idle';
}

function formatRestaurantDatasetStatus({
  status,
  dataset,
  error,
}: {
  status: 'idle' | 'loading' | 'ready' | 'unavailable';
  dataset: RestaurantDatasetResponse | null;
  error: string | null;
}) {
  if (status === 'ready') {
    return `ready${dataset?.recordCount !== undefined ? ` (${dataset.recordCount})` : ''}`;
  }

  if (status === 'loading') {
    return 'loading';
  }

  if (status === 'unavailable') {
    return error ? `unavailable: ${error}` : 'unavailable';
  }

  return 'not used';
}

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <MarkdownContext.Provider value={renderA2uiTextMarkdown}>
      <App />
    </MarkdownContext.Provider>
  </StrictMode>,
);
