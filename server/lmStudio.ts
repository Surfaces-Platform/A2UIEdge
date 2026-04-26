import { spawn } from 'node:child_process';
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import {
  candidateReviewUiIntentJsonSchema,
  parseCandidateReviewUiIntent,
  type CandidateReviewUiIntent,
} from '../shared/candidateReviewIntent';
import { candidateReviewPromptExample } from '../shared/candidateReviewPromptExample';
import {
  eventOpsUiIntentJsonSchema,
  parseEventOpsUiIntent,
  type EventOpsUiIntent,
} from '../shared/eventOpsIntent';
import { eventOpsPromptExample } from '../shared/eventOpsPromptExample';
import {
  homeProjectUiIntentJsonSchema,
  parseHomeProjectUiIntent,
  type HomeProjectUiIntent,
} from '../shared/homeProjectIntent';
import { homeProjectPromptExample } from '../shared/homeProjectPromptExample';
import {
  issueTriageUiIntentJsonSchema,
  parseIssueTriageUiIntent,
  type IssueTriageUiIntent,
} from '../shared/issueTriageIntent';
import { issueTriagePromptExample } from '../shared/issueTriagePromptExample';
import {
  lessonPlanUiIntentJsonSchema,
  parseLessonPlanUiIntent,
  type LessonPlanUiIntent,
} from '../shared/lessonPlanIntent';
import { lessonPlanPromptExample } from '../shared/lessonPlanPromptExample';
import {
  parseRestaurantUiIntent,
  restaurantUiIntentJsonSchema,
  type RestaurantUiIntent,
} from '../shared/restaurantIntent';
import { parseTravelUiIntent, travelUiIntentJsonSchema, type TravelUiIntent } from '../shared/travelIntent';
import { travelPromptExample } from '../shared/travelPromptExample';
import type { A2uiGenerationProfile } from '../shared/a2ui-generation-profiles/core/types';

export const lmStudioBaseUrl = process.env.LM_STUDIO_BASE_URL ?? 'http://localhost:1234/v1';
export const lmStudioModel =
  process.env.A2UI_LMSTUDIO_MODEL ?? process.env.LM_STUDIO_MODEL ?? 'google/gemma-4-e2b';
export const codexModel = process.env.A2UI_CODEX_MODEL ?? 'gpt-5.5';
export const codexBin = process.env.A2UI_CODEX_BIN ?? 'codex';
export const codexReasoningEffort = process.env.A2UI_CODEX_REASONING_EFFORT ?? 'medium';
export const lmStudioReasoningEffort = process.env.A2UI_LMSTUDIO_REASONING_EFFORT ?? 'provider-default';
export const codexTimeoutMs = Number(process.env.A2UI_CODEX_TIMEOUT_MS ?? 60000);

export type A2uiLlmProvider = 'codex-cli' | 'lmstudio';

export type ReasoningOption = {
  id: string;
  label: string;
  description?: string;
  default?: boolean;
};

export type ModelCatalogEntry = {
  id: string;
  name: string;
  provider: A2uiLlmProvider;
  source: 'catalog' | 'fallback';
  description?: string;
  defaultReasoningEffort?: string;
  reasoningOptions: ReasoningOption[];
};

export type LlmProviderSelection = {
  llmProvider?: A2uiLlmProvider;
  codexModel?: string;
  lmStudioModel?: string;
  codexReasoningEffort?: string;
  lmStudioReasoningEffort?: string;
};

export const defaultLlmProvider: A2uiLlmProvider =
  process.env.A2UI_LLM_PROVIDER === 'lmstudio' ? 'lmstudio' : 'codex-cli';

type ChatCompletionResponse = {
  choices?: Array<{
    message?: {
      content?: string;
    };
  }>;
};

type ChatMessage = {
  role: 'system' | 'user' | 'assistant';
  content: string;
};

type GenerationProfileOptions = {
  generationProfile?: A2uiGenerationProfile | null;
} & LlmProviderSelection;

function selectedModelForProvider(selection: LlmProviderSelection = {}) {
  const provider = selection.llmProvider ?? defaultLlmProvider;
  return provider === 'codex-cli'
    ? selection.codexModel || codexModel
    : selection.lmStudioModel || lmStudioModel;
}

function selectedReasoningForProvider(selection: LlmProviderSelection = {}) {
  const provider = selection.llmProvider ?? defaultLlmProvider;
  return provider === 'codex-cli'
    ? selection.codexReasoningEffort || codexReasoningEffort
    : selection.lmStudioReasoningEffort || lmStudioReasoningEffort;
}

export function defaultCodexReasoningOptions(defaultEffort = codexReasoningEffort): ReasoningOption[] {
  const labels: Record<string, string> = {
    low: 'Low',
    medium: 'Medium',
    high: 'High',
    xhigh: 'Extra high',
  };
  const descriptions: Record<string, string> = {
    low: 'Fast responses with lighter reasoning',
    medium: 'Balances speed and reasoning depth for everyday tasks',
    high: 'Greater reasoning depth for complex problems',
    xhigh: 'Extra high reasoning depth for complex problems',
  };

  return ['low', 'medium', 'high', 'xhigh'].map((id) => ({
    id,
    label: labels[id] ?? id,
    description: descriptions[id],
    default: id === defaultEffort,
  }));
}

export function defaultLmStudioReasoningOptions(): ReasoningOption[] {
  return [
    {
      id: 'provider-default',
      label: 'Model default',
      description: 'LM Studio /models does not expose standardized thinking or reasoning controls.',
      default: true,
    },
  ];
}

function fallbackCodexModels(): ModelCatalogEntry[] {
  return [
    {
      id: codexModel,
      name: codexModel,
      provider: 'codex-cli',
      source: 'fallback',
      defaultReasoningEffort: codexReasoningEffort,
      reasoningOptions: defaultCodexReasoningOptions(codexReasoningEffort),
    },
  ];
}

function fallbackLmStudioModels(): ModelCatalogEntry[] {
  return [
    {
      id: lmStudioModel,
      name: lmStudioModel,
      provider: 'lmstudio',
      source: 'fallback',
      defaultReasoningEffort: lmStudioReasoningEffort,
      reasoningOptions: defaultLmStudioReasoningOptions(),
    },
  ];
}

function normalizeModelEntries({
  ids,
  provider,
  source,
}: {
  ids: string[];
  provider: A2uiLlmProvider;
  source: 'catalog' | 'fallback';
}): ModelCatalogEntry[] {
  return Array.from(new Set(ids.filter(Boolean))).map((id) => ({
    id,
    name: id,
    provider,
    source,
    defaultReasoningEffort: provider === 'codex-cli' ? codexReasoningEffort : lmStudioReasoningEffort,
    reasoningOptions:
      provider === 'codex-cli'
        ? defaultCodexReasoningOptions(codexReasoningEffort)
        : defaultLmStudioReasoningOptions(),
  }));
}

function readOptionalString(value: unknown) {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : undefined;
}

function readCodexReasoningOptions(
  value: unknown,
  defaultEffort: string,
): ReasoningOption[] {
  if (!Array.isArray(value)) {
    return defaultCodexReasoningOptions(defaultEffort);
  }

  const options = value.flatMap((option) => {
    if (typeof option === 'string') {
      return [{ id: option, label: option, default: option === defaultEffort }];
    }

    if (typeof option !== 'object' || option === null || Array.isArray(option)) {
      return [];
    }

    const record = option as Record<string, unknown>;
    const id = readOptionalString(record.effort ?? record.id ?? record.name);
    if (!id) {
      return [];
    }

    return [
      {
        id,
        label: readOptionalString(record.label ?? record.name) ?? id,
        description: readOptionalString(record.description),
        default: id === defaultEffort,
      },
    ];
  });

  return options.length > 0 ? options : defaultCodexReasoningOptions(defaultEffort);
}

export async function listCodexModels(): Promise<ModelCatalogEntry[]> {
  const { stdout } = await runProcess({
    command: codexBin,
    args: ['debug', 'models'],
    timeoutMs: 15000,
  });

  const payload = parseJsonFromText(stdout);
  const rawModels = Array.isArray((payload as { models?: unknown }).models)
    ? ((payload as { models: unknown[] }).models)
    : Array.isArray(payload)
      ? (payload as unknown[])
      : [];
  const models = rawModels.flatMap((model): ModelCatalogEntry[] => {
    if (typeof model === 'string') {
      return [{
        id: model,
        name: model,
        provider: 'codex-cli',
        source: 'catalog',
        defaultReasoningEffort: codexReasoningEffort,
        reasoningOptions: defaultCodexReasoningOptions(codexReasoningEffort),
      }];
    }
    if (typeof model !== 'object' || model === null || Array.isArray(model)) {
      return [];
    }
    const record = model as Record<string, unknown>;
    const id = readOptionalString(record.slug ?? record.id ?? record.name);
    if (!id) {
      return [];
    }
    const defaultReasoningEffort = readOptionalString(record.default_reasoning_level) ?? codexReasoningEffort;
    return [{
      id,
      name: readOptionalString(record.display_name ?? record.name) ?? id,
      provider: 'codex-cli',
      source: 'catalog',
      description: readOptionalString(record.description),
      defaultReasoningEffort,
      reasoningOptions: readCodexReasoningOptions(record.supported_reasoning_levels, defaultReasoningEffort),
    }];
  });

  return models.length > 0 ? models : normalizeModelEntries({ ids: [codexModel], provider: 'codex-cli', source: 'catalog' });
}

export async function listLmStudioModelEntries(): Promise<ModelCatalogEntry[]> {
  let response: Response;
  try {
    response = await fetch(`${lmStudioBaseUrl}/models`);
  } catch (error) {
    throw new Error(
      `Cannot reach LM Studio at ${lmStudioBaseUrl}. Start LM Studio's local server and load ${lmStudioModel}. (${(error as Error).message})`,
    );
  }

  if (!response.ok) {
    throw new Error(`LM Studio returned ${response.status} from /models`);
  }

  const payload = (await response.json()) as { data?: Array<{ id?: string }> };
  const ids = payload.data?.flatMap((model) => (model.id ? [model.id] : [])) ?? [];
  return normalizeModelEntries({ ids, provider: 'lmstudio', source: 'catalog' });
}

export async function listLmStudioModels(): Promise<string[]> {
  return (await listLmStudioModelEntries()).map((model) => model.id);
}

export async function assertLmStudioReady(model = lmStudioModel): Promise<void> {
  const models = await listLmStudioModels();
  if (!models.includes(model)) {
    throw new Error(
      `LM Studio is reachable, but ${model} is not listed. Available models: ${models.join(', ') || '(none)'}`,
    );
  }
}

export async function assertLlmProviderReady(selection: LlmProviderSelection = {}): Promise<void> {
  const provider = selection.llmProvider ?? defaultLlmProvider;
  if (provider === 'lmstudio') {
    await assertLmStudioReady(selection.lmStudioModel || lmStudioModel);
    return;
  }

  const models = await listCodexModels();
  const selectedModel = selection.codexModel || codexModel;
  if (!models.some((model) => model.id === selectedModel)) {
    throw new Error(
      `Codex CLI is reachable, but ${selectedModel} is not listed. Available models: ${
        models.map((model) => model.id).join(', ') || '(none)'
      }`,
    );
  }
}

async function generateStructuredIntent<TIntent>({
  prompt,
  systemPrompt,
  examples = [],
  schemaName,
  schema,
  parse,
  maxTokens = 1200,
  generationProfile,
  llmProvider,
  codexModel: selectedCodexModel,
  lmStudioModel: selectedLmStudioModel,
  codexReasoningEffort: selectedCodexReasoningEffort,
  lmStudioReasoningEffort: selectedLmStudioReasoningEffort,
}: {
  prompt: string;
  systemPrompt: string[];
  examples?: Array<{ prompt: string; response: unknown }>;
  schemaName: string;
  schema: unknown;
  parse: (value: unknown) => TIntent;
  maxTokens?: number;
  generationProfile?: A2uiGenerationProfile | null;
} & LlmProviderSelection): Promise<TIntent> {
  const formattingRules = [
    'Plain JSON strings only: no Markdown, bullets, code fences, or inline formatting.',
    'Never prefix JSON string values with #, ##, ###, or Markdown heading syntax.',
  ];
  const profileGuidance = generationProfile ? [formatGenerationProfileGuidance(generationProfile)] : [];
  const messages: ChatMessage[] = [
    {
      role: 'system',
      content: [...systemPrompt, ...formattingRules, ...profileGuidance].join(' '),
    },
    ...examples.flatMap((example) => [
      {
        role: 'user' as const,
        content: example.prompt,
      },
      {
        role: 'assistant' as const,
        content: JSON.stringify(example.response),
      },
    ]),
    {
      role: 'user',
      content: prompt,
    },
  ];

  const provider = llmProvider ?? defaultLlmProvider;
  const selectedModel = selectedModelForProvider({
    llmProvider: provider,
    codexModel: selectedCodexModel,
    lmStudioModel: selectedLmStudioModel,
  });
  const selectedReasoningEffort = selectedReasoningForProvider({
    llmProvider: provider,
    codexReasoningEffort: selectedCodexReasoningEffort,
    lmStudioReasoningEffort: selectedLmStudioReasoningEffort,
  });

  if (provider === 'codex-cli') {
    return generateCodexCliStructuredIntent({
      messages,
      schemaName,
      schema,
      parse,
      model: selectedModel,
      reasoningEffort: selectedReasoningEffort,
      timeoutMs: codexTimeoutMs,
    });
  }

  const response = await fetch(`${lmStudioBaseUrl}/chat/completions`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      model: selectedModel,
      messages,
      response_format: {
        type: 'json_schema',
        json_schema: {
          name: schemaName,
          strict: true,
          schema,
        },
      },
      temperature: 0.1,
      max_tokens: maxTokens,
      stream: false,
    }),
  });

  if (!response.ok) {
    const details = await response.text();
    throw new Error(`LM Studio returned ${response.status}: ${details}`);
  }

  const payload = (await response.json()) as ChatCompletionResponse;
  const content = payload.choices?.[0]?.message?.content;
  if (!content) {
    throw new Error('LM Studio response did not include choices[0].message.content');
  }

  let parsed: unknown;
  try {
    parsed = JSON.parse(content);
  } catch (error) {
    throw new Error(`LM Studio returned non-JSON content: ${(error as Error).message}`);
  }

  return parse(parsed);
}

export function buildCodexExecArgs({
  model,
  reasoningEffort = codexReasoningEffort,
  schemaPath,
  outputPath,
  cwd,
}: {
  model: string;
  reasoningEffort?: string;
  schemaPath: string;
  outputPath: string;
  cwd: string;
}) {
  return [
    'exec',
    '--ephemeral',
    '--skip-git-repo-check',
    '--ignore-rules',
    '--sandbox',
    'read-only',
    '-c',
    'approval_policy="never"',
    '--cd',
    cwd,
    '-m',
    model,
    '-c',
    `model_reasoning_effort="${reasoningEffort}"`,
    '--output-schema',
    schemaPath,
    '--output-last-message',
    outputPath,
    '-',
  ];
}

async function generateCodexCliStructuredIntent<TIntent>({
  messages,
  schemaName,
  schema,
  parse,
  model,
  reasoningEffort,
  timeoutMs,
}: {
  messages: ChatMessage[];
  schemaName: string;
  schema: unknown;
  parse: (value: unknown) => TIntent;
  model: string;
  reasoningEffort: string;
  timeoutMs: number;
}): Promise<TIntent> {
  const tempDir = await mkdtemp(join(tmpdir(), 'a2ui-codex-'));
  const schemaPath = join(tempDir, `${schemaName}.schema.json`);
  const outputPath = join(tempDir, `${schemaName}.json`);

  try {
    await writeFile(schemaPath, JSON.stringify(schema, null, 2));
    const prompt = formatCodexPrompt(messages);
    const args = buildCodexExecArgs({
      model,
      reasoningEffort,
      schemaPath,
      outputPath,
      cwd: tempDir,
    });
    const { stdout } = await runProcess({
      command: codexBin,
      args,
      stdin: prompt,
      timeoutMs,
    });
    const output = await readFile(outputPath, 'utf8').catch(() => stdout);
    const parsed = parseJsonFromText(output);
    return parse(parsed);
  } finally {
    await rm(tempDir, { recursive: true, force: true });
  }
}

function formatCodexPrompt(messages: ChatMessage[]) {
  return [
    'Generate only the structured JSON object requested by the schema file.',
    'Do not inspect files, run commands, emit Markdown, or include prose outside JSON.',
    ...messages.map((message) => `${message.role.toUpperCase()}:\n${message.content}`),
  ].join('\n\n');
}

function parseJsonFromText(text: string): unknown {
  const trimmed = text.trim();
  if (!trimmed) {
    throw new Error('Model provider returned empty output.');
  }

  try {
    return JSON.parse(trimmed);
  } catch {
    const fenced = trimmed.match(/```(?:json)?\s*([\s\S]*?)\s*```/i);
    if (fenced?.[1]) {
      return JSON.parse(fenced[1]);
    }

    const firstBrace = trimmed.indexOf('{');
    const lastBrace = trimmed.lastIndexOf('}');
    if (firstBrace >= 0 && lastBrace > firstBrace) {
      return JSON.parse(trimmed.slice(firstBrace, lastBrace + 1));
    }

    throw new Error('Model provider returned non-JSON output.');
  }
}

function runProcess({
  command,
  args,
  stdin,
  timeoutMs,
}: {
  command: string;
  args: string[];
  stdin?: string;
  timeoutMs: number;
}): Promise<{ stdout: string; stderr: string }> {
  return new Promise((resolve, reject) => {
    const child = spawn(command, args, {
      stdio: ['pipe', 'pipe', 'pipe'],
      env: process.env,
    });
    const stdout: Buffer[] = [];
    const stderr: Buffer[] = [];
    let settled = false;
    const timeout = setTimeout(() => {
      if (settled) {
        return;
      }
      settled = true;
      child.kill('SIGTERM');
      reject(new Error(`${command} ${args.join(' ')} timed out after ${timeoutMs}ms`));
    }, timeoutMs);

    child.stdout.on('data', (chunk) => stdout.push(Buffer.from(chunk)));
    child.stderr.on('data', (chunk) => stderr.push(Buffer.from(chunk)));
    child.on('error', (error) => {
      if (settled) {
        return;
      }
      settled = true;
      clearTimeout(timeout);
      reject(error);
    });
    child.on('close', (code) => {
      if (settled) {
        return;
      }
      settled = true;
      clearTimeout(timeout);
      const stdoutText = Buffer.concat(stdout).toString('utf8');
      const stderrText = Buffer.concat(stderr).toString('utf8');
      if (code !== 0) {
        reject(new Error(`${command} ${args.join(' ')} exited ${code}: ${stderrText || stdoutText}`));
        return;
      }
      resolve({ stdout: stdoutText, stderr: stderrText });
    });

    if (stdin !== undefined) {
      child.stdin.end(stdin);
    } else {
      child.stdin.end();
    }
  });
}

export async function generateRestaurantIntent(
  prompt: string,
  options: GenerationProfileOptions = {},
): Promise<RestaurantUiIntent> {
  return generateStructuredIntent({
    prompt,
    systemPrompt: [
      'Convert restaurant-booking requests to schema-valid JSON only.',
      'Use stable lowercase kebab-case IDs and one to four plausible restaurants.',
      'User-facing title, summary, labels, restaurant names, notes, and field values must be plain display copy, never action IDs, snake_case, kebab-case, or internal operation names.',
      'Do not infer current user location. If the request does not name a city, neighborhood, or venue area, set location to "Location needed" and make restaurant options clearly pending that location.',
      'After confirm-reservation continuations, update visible copy to say confirmation ready and explicitly say no external reservation system has been changed.',
      'If actionContext exists, it overrides prompt/current intent; regenerate fresh restaurant ids/names/details when edited cuisine/location makes old candidates stale.',
      'Allowed primary actions are confirm-reservation and refine-search.',
    ],
    schemaName: 'restaurant_ui_intent',
    schema: restaurantUiIntentJsonSchema,
    parse: parseRestaurantUiIntent,
    maxTokens: 900,
    generationProfile: options.generationProfile,
    llmProvider: options.llmProvider,
    codexModel: options.codexModel,
    lmStudioModel: options.lmStudioModel,
    codexReasoningEffort: options.codexReasoningEffort,
    lmStudioReasoningEffort: options.lmStudioReasoningEffort,
  });
}

export async function generateTravelIntent(
  prompt: string,
  options: GenerationProfileOptions = {},
): Promise<TravelUiIntent> {
  return generateStructuredIntent({
    prompt,
    systemPrompt: [
      'You convert weekend city travel requests into compact itinerary UI intent JSON.',
      'Return only JSON matching the schema. Do not emit A2UI, Markdown, comments, or prose.',
      'Use stable lowercase kebab-case IDs for days, activities, and actions.',
      'User-facing title, summary, labels, day titles, activity titles, notes, and field values must be plain display copy, never action IDs, snake_case, kebab-case, or internal operation names.',
      'Create two to four daily plans, each with two to four plausible activities.',
      'Keep all travel content model-only and avoid claiming real booking, inventory, pricing, or availability.',
      'Do not claim any external travel booking, map, calendar, lodging, restaurant, or pricing system has changed.',
      'Allowed primary actions are save-itinerary, refine-budget, and swap-activity.',
      'Preserve all approved Travel actions when the profile allows them, with display labels Save itinerary, Refine budget, and Swap activity.',
    ],
    examples: [
      {
        prompt: travelPromptExample.prompt,
        response: travelPromptExample.intent,
      },
    ],
    schemaName: 'travel_ui_intent',
    schema: travelUiIntentJsonSchema,
    parse: parseTravelUiIntent,
    maxTokens: 1800,
    generationProfile: options.generationProfile,
    llmProvider: options.llmProvider,
    codexModel: options.codexModel,
    lmStudioModel: options.lmStudioModel,
    codexReasoningEffort: options.codexReasoningEffort,
    lmStudioReasoningEffort: options.lmStudioReasoningEffort,
  });
}

export async function generateCandidateReviewIntent(
  prompt: string,
  options: GenerationProfileOptions = {},
): Promise<CandidateReviewUiIntent> {
  return generateStructuredIntent({
    prompt,
    systemPrompt: [
      'You convert hiring-review requests into compact candidate review UI intent JSON.',
      'Return only JSON matching the schema. Do not emit A2UI, Markdown, comments, or prose.',
      'Use stable lowercase kebab-case candidate IDs.',
      'Create two to four differentiated candidates with concrete strengths, concerns, recommendations, and interview focus.',
      'Allowed primary actions are advance-candidate, schedule-panel, and request-more-signal.',
      'Do not repeat the same summary, strengths, concerns, or recommendation structure across candidates.',
      'Avoid vague filler such as strong communicator, good culture fit, needs more experience, or solid background unless paired with concrete evidence tied to the role.',
      'Each recommendation must explain why the candidate should advance, pause, or need more signal.',
      'Make the hiring language specific to the role context and review criteria.',
      'Keep content synthetic and do not imply real outreach, scheduling, or hiring system side effects.',
    ],
    examples: [
      {
        prompt: candidateReviewPromptExample.prompt,
        response: candidateReviewPromptExample.intent,
      },
    ],
    schemaName: 'candidate_review_ui_intent',
    schema: candidateReviewUiIntentJsonSchema,
    parse: parseCandidateReviewUiIntent,
    maxTokens: 2000,
    generationProfile: options.generationProfile,
    llmProvider: options.llmProvider,
    codexModel: options.codexModel,
    lmStudioModel: options.lmStudioModel,
    codexReasoningEffort: options.codexReasoningEffort,
    lmStudioReasoningEffort: options.lmStudioReasoningEffort,
  });
}

export async function generateIssueTriageIntent(
  prompt: string,
  options: GenerationProfileOptions = {},
): Promise<IssueTriageUiIntent> {
  return generateStructuredIntent({
    prompt,
    systemPrompt: [
      'You convert engineering bug-triage requests into compact issue triage UI intent JSON.',
      'Return only JSON matching the schema. Do not emit A2UI, Markdown, comments, or prose.',
      'Use stable lowercase kebab-case issue IDs.',
      'Create two to five concrete issues with differentiated severity, impact, repro steps, evidence, recommendation, and owner suggestion.',
      'Allowed primary actions are assign-owner, prioritize-fix, and request-more-info.',
      'Do not repeat the same summary, evidence, owner suggestion, or recommendation structure across issues.',
      'Avoid vague filler such as investigate further, edge case, monitor this, flaky behavior, or needs follow-up unless paired with concrete repro and evidence tied to the issue.',
      'Each recommendation must explain why the issue should be fixed now, queued behind another risk, or pushed for more signal.',
      'Keep every issue grounded in realistic engineering triage language specific to the subsystem and failure mode.',
      'Keep all content model-only and do not imply real bug assignment, shipping, or production changes.',
    ],
    examples: [
      {
        prompt: issueTriagePromptExample.prompt,
        response: issueTriagePromptExample.intent,
      },
    ],
    schemaName: 'issue_triage_ui_intent',
    schema: issueTriageUiIntentJsonSchema,
    parse: parseIssueTriageUiIntent,
    maxTokens: 2200,
    generationProfile: options.generationProfile,
    llmProvider: options.llmProvider,
    codexModel: options.codexModel,
    lmStudioModel: options.lmStudioModel,
    codexReasoningEffort: options.codexReasoningEffort,
    lmStudioReasoningEffort: options.lmStudioReasoningEffort,
  });
}

export async function generateEventOpsIntent(
  prompt: string,
  options: GenerationProfileOptions = {},
): Promise<EventOpsUiIntent> {
  return generateStructuredIntent({
    prompt,
    systemPrompt: [
      'You convert event operations requests into compact run-of-show UI intent JSON.',
      'Return only JSON matching the schema. Do not emit A2UI, Markdown, comments, or prose.',
      'Use stable lowercase kebab-case runbook item IDs.',
      'Create two to five concrete runbook items with differentiated phase, owner, timing, risks, dependencies, and day-of adjustment.',
      'Allowed primary actions are assign-shift, adjust-runbook, and flag-event-risk.',
      'Do not repeat the same summary, risks, dependencies, or adjustment structure across runbook items.',
      'Keep all content model-only and do not imply real shift assignment, vendor messaging, venue changes, staffing changes, or emergency response.',
    ],
    examples: [
      {
        prompt: eventOpsPromptExample.prompt,
        response: eventOpsPromptExample.intent,
      },
    ],
    schemaName: 'event_ops_ui_intent',
    schema: eventOpsUiIntentJsonSchema,
    parse: parseEventOpsUiIntent,
    maxTokens: 2200,
    generationProfile: options.generationProfile,
    llmProvider: options.llmProvider,
    codexModel: options.codexModel,
    lmStudioModel: options.lmStudioModel,
    codexReasoningEffort: options.codexReasoningEffort,
    lmStudioReasoningEffort: options.lmStudioReasoningEffort,
  });
}

export async function generateLessonPlanIntent(
  prompt: string,
  options: GenerationProfileOptions = {},
): Promise<LessonPlanUiIntent> {
  return generateStructuredIntent({
    prompt,
    systemPrompt: [
      'You convert teaching and learning requests into compact adaptive lesson plan UI intent JSON.',
      'Return only JSON matching the schema. Do not emit A2UI, Markdown, comments, or prose.',
      'Use stable lowercase kebab-case activity IDs.',
      'Create two to five concrete lesson activities with differentiated mode, duration, materials, accessibility supports, assessment signal, teacher move, and student outcome.',
      'Allowed primary actions are adapt-difficulty, create-materials, and plan-assessment.',
      'Do not repeat the same summary, materials, support, or assessment structure across activities.',
      'Keep all content model-only and do not imply real grading, LMS updates, student-record changes, family messaging, or special-education decisions.',
    ],
    examples: [
      {
        prompt: lessonPlanPromptExample.prompt,
        response: lessonPlanPromptExample.intent,
      },
    ],
    schemaName: 'lesson_plan_ui_intent',
    schema: lessonPlanUiIntentJsonSchema,
    parse: parseLessonPlanUiIntent,
    maxTokens: 2200,
    generationProfile: options.generationProfile,
    llmProvider: options.llmProvider,
    codexModel: options.codexModel,
    lmStudioModel: options.lmStudioModel,
    codexReasoningEffort: options.codexReasoningEffort,
    lmStudioReasoningEffort: options.lmStudioReasoningEffort,
  });
}

export async function generateHomeProjectIntent(
  prompt: string,
  options: GenerationProfileOptions = {},
): Promise<HomeProjectUiIntent> {
  return generateStructuredIntent({
    prompt,
    systemPrompt: [
      'You convert home improvement planning requests into compact project planning UI intent JSON.',
      'Return only JSON matching the schema. Do not emit A2UI, Markdown, comments, or prose.',
      'Use stable lowercase kebab-case task IDs.',
      'Create two to five concrete project tasks with differentiated phase, priority, time estimate, materials, risks, next step, and owner suggestion.',
      'Allowed primary actions are revise-scope, build-materials-list, and schedule-steps.',
      'Do not repeat the same summary, materials, risks, next step, or owner suggestion across tasks.',
      'Keep all content model-only and do not imply real purchasing, contractor booking, permit filing, calendar changes, or safety-critical work execution.',
    ],
    examples: [
      {
        prompt: homeProjectPromptExample.prompt,
        response: homeProjectPromptExample.intent,
      },
    ],
    schemaName: 'home_project_ui_intent',
    schema: homeProjectUiIntentJsonSchema,
    parse: parseHomeProjectUiIntent,
    maxTokens: 2200,
    generationProfile: options.generationProfile,
    llmProvider: options.llmProvider,
    codexModel: options.codexModel,
    lmStudioModel: options.lmStudioModel,
    codexReasoningEffort: options.codexReasoningEffort,
    lmStudioReasoningEffort: options.lmStudioReasoningEffort,
  });
}

function formatGenerationProfileGuidance(profile: A2uiGenerationProfile) {
  const requiredSections = profile.layout_rules.required_sections.join(', ');
  const requiredDataPaths = profile.data_rules.required_data_paths.join(', ');
  const allowedActions = profile.action_rules.allowed_event_ids.join(', ');
  const requiredActionPaths = profile.action_rules.required_context_paths.join(', ');

  return [
    `AJKit profile active: ${profile.profile_id}; surface=${profile.surface_domain}.`,
    `Components=${profile.allowed_a2ui_components.join(',')}.`,
    `Sections=${requiredSections}.`,
    `Actions=${allowedActions}; maxActions=${profile.layout_rules.max_primary_actions}; actionContext=${requiredActionPaths}.`,
    `Data=${requiredDataPaths}.`,
    'Do not choose colors/classes/CSS/skins; AJKit resolves experience after intent validation.',
    'Return schema-valid intent JSON only.',
  ].join(' ');
}
