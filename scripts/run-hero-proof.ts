import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { relative, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { chromium, type Browser, type Page } from 'playwright-chromium';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import { createApp } from '../server/index';
import {
  clearAjkitResponseCaches,
  loadGenerationProfile,
  resolveAjkitLoopbackEndpoint,
  resolveAjkitRoot,
  resolveExperienceDirective,
} from '../server/ajkitProfiles';
import { buildActionContinuationPrompt } from '../src/actionContinuation';

type HeroEvidence = {
  surfaceText: string;
  bodyText: string;
  visualProfile: string | null;
  directiveMode: string | null;
  transport: string | null;
  tone: string | null;
  density: string | null;
  grouping: string | null;
  prioritySections: string | null;
  continuationCoherence: string | null;
  directiveRationale: string | null;
  accentPrimary: string;
  accentSecondary: string;
  surfaceMuted: string;
  intent: Record<string, unknown> | null;
};

type HeroProofResult = {
  version: '1.0.0';
  kind: 'a2ui_hero_proof';
  generatedAt: string;
  baseUrl: string;
  prompt: string;
  edit: {
    field: 'Cuisine';
    from: 'Italian';
    to: 'Japanese';
  };
  action: 'refine-search';
  initialDirectiveMode: string | null;
  continuationDirectiveMode: string | null;
  initialTransport: string | null;
  continuationTransport: string | null;
  initialVisualProfile: string | null;
  continuationVisualProfile: string | null;
  visualDelta: boolean;
  contentDelta: boolean;
  layoutDelta: boolean;
  staleContentFindings: string[];
  warmupLatency: HeroProofWarmupLatency;
  latency: {
    generateMs: number;
    editContinuationMs: number;
  };
  screenshots: {
    initial: string;
    continuation: string;
  };
  evidence: {
    initial: HeroEvidence;
    continuation: HeroEvidence;
  };
  score: number;
  passed: boolean;
  failureReasons: string[];
  baselineComparison?: HeroBaselineComparison;
};

type HeroProofWarmupLatency = {
  ajkitProfileMs: number;
  ajkitInitialDirectiveMs: number;
  ajkitContinuationDirectiveMs: number;
  appInitialGenerateMs: number;
  appContinuationMs: number;
};

type HeroProofBaseline = {
  version: '1.0.0';
  kind: 'a2ui_hero_baseline';
  label: string;
  establishedAt: string;
  sourceReport?: string;
  required: {
    scoreMin: number;
    initialDirectiveMode: string;
    continuationDirectiveMode: string;
    initialTransport: string;
    continuationTransport: string;
    initialVisualProfile: string;
    continuationVisualProfile: string;
    continuationStatuses: string[];
    visualDelta: true;
    contentDelta: true;
    layoutDelta: true;
    staleContentFindingsMax: number;
  };
  latency: Record<string, { baselineMs: number; maxMs: number }>;
};

type HeroBaselineComparison = {
  baselinePath: string;
  baselineLabel: string;
  status: 'pass' | 'warn' | 'fail';
  failures: string[];
  warnings: string[];
  checks: HeroBaselineCheck[];
};

type HeroBaselineCheck = {
  id: string;
  label: string;
  status: 'pass' | 'warn' | 'fail';
  actual: string | number | boolean | null;
  expected?: string | number | boolean | string[];
  baseline?: number;
  max?: number;
  message?: string;
};

const heroPrompt = 'Find an Italian dinner reservation for two tomorrow at 7 near Hayes Valley.';
const outputRoot = resolve('output/hero-proof');
const assetDir = resolve(outputRoot, 'assets');
const defaultBaselinePath = resolve('scripts/baselines/hero-proof-baseline.json');
const timestamp = new Date().toISOString().replace(/[:.]/g, '-');

async function main() {
  await mkdir(assetDir, { recursive: true });
  const envRestore = setHeroEnvironment();
  clearAjkitResponseCaches();

  const hosted = process.env.HERO_PROOF_BASE_URL?.trim();
  const ajkitLoopback = await ensureAjkitLoopback();
  const proofServer = hosted ? null : await startProofServer();
  const baseUrl = hosted ?? proofServer?.url;
  if (!baseUrl) {
    throw new Error('Unable to resolve hero proof base URL.');
  }

  let browser: Browser | undefined;
  try {
    const ajkitWarmupLatency = await warmAjkitHeroPath();
    const appWarmupLatency = await warmAppHeroPath(baseUrl);
    const warmupLatency = {
      ...ajkitWarmupLatency,
      ...appWarmupLatency,
    };
    browser = await chromium.launch({ headless: process.env.HERO_PROOF_HEADED !== '1' });
    const page = await browser.newPage({ viewport: { width: 1440, height: 940 } });
    const result = await runHeroWorkflow(page, baseUrl, warmupLatency);
    await applyHeroBaselineComparison(result);
    await page.close();

    const jsonPath = resolve(outputRoot, `hero-proof-${timestamp}.json`);
    const markdownPath = resolve(outputRoot, `hero-proof-${timestamp}.md`);
    await writeFile(jsonPath, `${JSON.stringify(result, null, 2)}\n`);
    await writeFile(markdownPath, renderMarkdown(result, markdownPath));
    process.stdout.write(`Hero proof report written:\n${jsonPath}\n${markdownPath}\n`);
    if (result.baselineComparison) {
      process.stdout.write(renderBaselineConsoleSummary(result.baselineComparison));
    }

    if (!result.passed) {
      process.exitCode = 1;
    }
  } finally {
    await browser?.close();
    await proofServer?.close();
    await ajkitLoopback.close();
    envRestore();
  }
}

function setHeroEnvironment() {
  const previous = {
    A2UI_AJKIT_REQUIRE_LOOPBACK: process.env.A2UI_AJKIT_REQUIRE_LOOPBACK,
    A2UI_AJKIT_CACHE: process.env.A2UI_AJKIT_CACHE,
    A2UI_LOCAL_INTENT_CACHE: process.env.A2UI_LOCAL_INTENT_CACHE,
    A2UI_AJKIT_EXPERIENCE_DIRECTIVE_TIMEOUT_MS: process.env.A2UI_AJKIT_EXPERIENCE_DIRECTIVE_TIMEOUT_MS,
  };
  process.env.A2UI_AJKIT_REQUIRE_LOOPBACK = '1';
  process.env.A2UI_AJKIT_CACHE = '1';
  process.env.A2UI_LOCAL_INTENT_CACHE = '1';
  process.env.A2UI_AJKIT_EXPERIENCE_DIRECTIVE_TIMEOUT_MS ??= '20000';

  return () => {
    restoreEnvValue('A2UI_AJKIT_REQUIRE_LOOPBACK', previous.A2UI_AJKIT_REQUIRE_LOOPBACK);
    restoreEnvValue('A2UI_AJKIT_CACHE', previous.A2UI_AJKIT_CACHE);
    restoreEnvValue('A2UI_LOCAL_INTENT_CACHE', previous.A2UI_LOCAL_INTENT_CACHE);
    restoreEnvValue(
      'A2UI_AJKIT_EXPERIENCE_DIRECTIVE_TIMEOUT_MS',
      previous.A2UI_AJKIT_EXPERIENCE_DIRECTIVE_TIMEOUT_MS,
    );
  };
}

function restoreEnvValue(key: string, value: string | undefined) {
  if (value === undefined) {
    delete process.env[key];
  } else {
    process.env[key] = value;
  }
}

async function warmAppHeroPath(baseUrl: string) {
  const initialStartedAt = performance.now();
  const initialResponse = await postGenerateUi(baseUrl, {
    prompt: heroPrompt,
    experiment: 'restaurant',
    ajkitMcpEnabled: true,
  });
  const appInitialGenerateMs = Math.round(performance.now() - initialStartedAt);
  const initialIntent = initialResponse.intent;
  const actionContext = createHeroActionContext(initialIntent);
  const continuationPrompt = buildActionContinuationPrompt({
    surfaceLabel: 'Restaurant',
    experiment: 'restaurant',
    originalPrompt: heroPrompt,
    currentIntent: initialIntent,
    action: {
      name: 'refine-search',
      sourceComponentId: 'action-refine-search',
      surfaceId: 'restaurant-booking',
      context: actionContext,
    },
  });

  const continuationStartedAt = performance.now();
  await postGenerateUi(baseUrl, {
    prompt: continuationPrompt,
    experiment: 'restaurant',
    ajkitMcpEnabled: true,
    actionContext,
  });
  const appContinuationMs = Math.round(performance.now() - continuationStartedAt);

  return {
    appInitialGenerateMs,
    appContinuationMs,
  };
}

async function postGenerateUi(baseUrl: string, body: Record<string, unknown>) {
  const response = await fetch(`${baseUrl}/api/generate-ui`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const payload = await response.json() as { error?: string; intent?: Record<string, unknown> };
  if (!response.ok || !payload.intent) {
    throw new Error(`Hero warmup generation failed: ${payload.error ?? response.statusText}`);
  }
  return payload as { intent: Record<string, unknown> };
}

function createHeroActionContext(intent: Record<string, unknown>) {
  return {
    booking: {
      partySize: String(intent.partySize ?? '2'),
      dateTime: String(intent.dateTime ?? 'tomorrow at 7'),
      cuisine: 'Japanese',
      location: String(intent.location ?? 'Hayes Valley'),
    },
    restaurants: Array.isArray(intent.restaurants) ? intent.restaurants : [],
  };
}

async function warmAjkitHeroPath() {
  const profileStartedAt = performance.now();
  const profileResponse = await loadGenerationProfile({
    surface: 'restaurant',
    source: 'live',
    featureIntent: heroPrompt,
  });
  const ajkitProfileMs = Math.round(performance.now() - profileStartedAt);
  const allowedComponents = profileResponse.profile.allowed_a2ui_components;
  const allowedActions = profileResponse.profile.action_rules.allowed_event_ids;

  const initialDirectiveStartedAt = performance.now();
  await resolveExperienceDirective({
    surface: 'restaurant',
    source: 'live',
    profileId: profileResponse.profile.profile_id,
    featureIntent: heroPrompt,
    intent: {
      title: 'Italian dinner near Hayes Valley',
      summary: 'Initial Italian dinner search context for two people.',
      cuisine: 'Italian',
      location: 'Hayes Valley',
    },
    visualSignals: [
      { type: 'affinity', value: 'cuisine:Italian', confidence: 0.75, source: { kind: 'prompt' } },
      { type: 'environment', value: 'place:Hayes Valley', confidence: 0.7, source: { kind: 'prompt' } },
    ],
    environment: {
      interaction: 'initial',
      renderer: 'a2ui-react-v0.9',
      proofWarmup: true,
    },
    allowedComponents,
    allowedActions,
  });
  const ajkitInitialDirectiveMs = Math.round(performance.now() - initialDirectiveStartedAt);

  const continuationDirectiveStartedAt = performance.now();
  await resolveExperienceDirective({
    surface: 'restaurant',
    source: 'live',
    profileId: profileResponse.profile.profile_id,
    featureIntent:
      'Continue the restaurant surface after the recorded user action using authoritative edited context: booking.cuisine=Japanese.',
    intent: {
      title: 'Japanese dinner near Hayes Valley',
      summary: 'Continuation context after the user edited cuisine from Italian to Japanese.',
      cuisine: 'Japanese',
      location: 'Hayes Valley',
    },
    actionContext: {
      booking: {
        partySize: '2',
        dateTime: 'tomorrow at 7',
        cuisine: 'Japanese',
        location: 'Hayes Valley',
      },
    },
    visualSignals: [
      { type: 'affinity', value: 'context:Japanese', confidence: 0.9, source: { kind: 'action', path: '/booking/cuisine' } },
      { type: 'environment', value: 'place:Hayes Valley', confidence: 0.7, source: { kind: 'action', path: '/booking/location' } },
    ],
    environment: {
      interaction: 'continuation',
      renderer: 'a2ui-react-v0.9',
      actionContextAuthority: 'authoritative-user-runtime-context',
      actionContextSummary: ['booking.cuisine=Japanese', 'booking.location=Hayes Valley'],
      proofWarmup: true,
    },
    allowedComponents,
    allowedActions,
  });
  const ajkitContinuationDirectiveMs = Math.round(performance.now() - continuationDirectiveStartedAt);

  return {
    ajkitProfileMs,
    ajkitInitialDirectiveMs,
    ajkitContinuationDirectiveMs,
  };
}

async function runHeroWorkflow(
  page: Page,
  baseUrl: string,
  warmupLatency: HeroProofWarmupLatency,
): Promise<HeroProofResult> {
  await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
  await page.getByLabel('Experiment mode').selectOption('restaurant');
  await page.locator('#prompt').fill(heroPrompt);
  await page.getByLabel('AJKit MCP').check();

  const generateStarted = performance.now();
  await page.getByRole('button', { name: 'Generate' }).click();
  await page.waitForFunction(
    () =>
      document.querySelector('.surface-frame')?.textContent?.toLowerCase().includes('italian') &&
      document.body.innerText.includes('profile pass') &&
      document.querySelector('.surface-frame')?.getAttribute('data-a2ui-directive-mode') === 'model-directed',
    undefined,
    { timeout: 30000 },
  );
  const generateMs = Math.round(performance.now() - generateStarted);
  const initialScreenshot = resolve(assetDir, `${timestamp}-restaurant-initial.png`);
  await page.screenshot({ path: initialScreenshot, fullPage: false });
  const initial = await readHeroEvidence(page);

  await fillCuisine(page, 'Japanese');
  const continuationStarted = performance.now();
  await clickRefineSearch(page);
  await page.waitForFunction(
    () =>
      document.body.innerText.includes('refine-search') &&
      Boolean(document.querySelector('.surface-frame')?.getAttribute('data-a2ui-continuation-coherence')),
    undefined,
    { timeout: 30000 },
  );
  await page.waitForFunction(
    () => document.querySelector('.surface-frame')?.textContent?.toLowerCase().includes('japanese'),
    undefined,
    { timeout: 30000 },
  );
  const editContinuationMs = Math.round(performance.now() - continuationStarted);
  const continuationScreenshot = resolve(assetDir, `${timestamp}-restaurant-japanese-continuation.png`);
  await page.screenshot({ path: continuationScreenshot, fullPage: false });
  const continuation = await readHeroEvidence(page);

  const staleContentFindings = findStaleContentFindings(initial, continuation);
  const visualDelta = hasVisualDelta(initial, continuation);
  const contentDelta = hasContentDelta(initial, continuation);
  const layoutDelta = hasLayoutDelta(initial, continuation);
  const failureReasons = findFailureReasons({
    initial,
    continuation,
    visualDelta,
    contentDelta,
    layoutDelta,
    staleContentFindings,
    generateMs,
    editContinuationMs,
  });
  const score = scoreHero({
    visualDelta,
    contentDelta,
    layoutDelta,
    staleContentFindings,
    initial,
    continuation,
    generateMs,
    editContinuationMs,
  });

  return {
    version: '1.0.0',
    kind: 'a2ui_hero_proof',
    generatedAt: new Date().toISOString(),
    baseUrl,
    prompt: heroPrompt,
    edit: {
      field: 'Cuisine',
      from: 'Italian',
      to: 'Japanese',
    },
    action: 'refine-search',
    initialDirectiveMode: initial.directiveMode,
    continuationDirectiveMode: continuation.directiveMode,
    initialTransport: initial.transport,
    continuationTransport: continuation.transport,
    initialVisualProfile: initial.visualProfile,
    continuationVisualProfile: continuation.visualProfile,
    visualDelta,
    contentDelta,
    layoutDelta,
    staleContentFindings,
    warmupLatency,
    latency: {
      generateMs,
      editContinuationMs,
    },
    screenshots: {
      initial: initialScreenshot,
      continuation: continuationScreenshot,
    },
    evidence: {
      initial,
      continuation,
    },
    score,
    passed: failureReasons.length === 0 && score >= 2.8,
    failureReasons,
  };
}

async function fillCuisine(page: Page, value: string) {
  const labeled = page.getByLabel('Cuisine');
  if (await labeled.count()) {
    await labeled.first().fill(value);
    return;
  }

  await page.locator('.surface-frame input').nth(2).fill(value);
}

async function clickRefineSearch(page: Page) {
  const button = page.getByRole('button', { name: /refine search/i });
  if (await button.count()) {
    await button.first().click();
    return;
  }

  await page.locator('.surface-frame button').filter({ hasText: /refine search/i }).first().click();
}

async function readHeroEvidence(page: Page): Promise<HeroEvidence> {
  return page.evaluate<HeroEvidence>(`(() => {
    const surfaceFrame = document.querySelector('.surface-frame');
    const style = surfaceFrame ? window.getComputedStyle(surfaceFrame) : null;
    const readDetails = (summaryLabel) => {
      for (const details of Array.from(document.querySelectorAll('details'))) {
        const summary = details.querySelector('summary')?.textContent?.trim();
        if (summary === summaryLabel) {
          return details.querySelector('pre')?.textContent ?? null;
        }
      }
      return null;
    };
    const parseJson = (value) => {
      if (!value) {
        return null;
      }
      try {
        return JSON.parse(value);
      } catch {
        return null;
      }
    };
    return {
      surfaceText: surfaceFrame?.innerText ?? '',
      bodyText: document.body.innerText,
      visualProfile: surfaceFrame?.getAttribute('data-a2ui-visual-profile') ?? null,
      directiveMode: surfaceFrame?.getAttribute('data-a2ui-directive-mode') ?? null,
      transport: surfaceFrame?.getAttribute('data-a2ui-experience-transport') ?? null,
      tone: surfaceFrame?.getAttribute('data-a2ui-tone') ?? null,
      density: surfaceFrame?.getAttribute('data-a2ui-density') ?? null,
      grouping: surfaceFrame?.getAttribute('data-a2ui-grouping') ?? null,
      prioritySections: surfaceFrame?.getAttribute('data-a2ui-priority-sections') ?? null,
      continuationCoherence: surfaceFrame?.getAttribute('data-a2ui-continuation-coherence') ?? null,
      directiveRationale: surfaceFrame?.getAttribute('data-a2ui-directive-rationale') ?? null,
      accentPrimary: style?.getPropertyValue('--a2ui-token-accent-primary').trim() ?? '',
      accentSecondary: style?.getPropertyValue('--a2ui-token-accent-secondary').trim() ?? '',
      surfaceMuted: style?.getPropertyValue('--a2ui-token-surface-muted').trim() ?? '',
      intent: parseJson(readDetails('Intent JSON')),
    };
  })()`);
}

function findStaleContentFindings(initial: HeroEvidence, continuation: HeroEvidence) {
  const findings: string[] = [];
  const continuationIntent = continuation.intent;
  const continuationRestaurants = Array.isArray(continuationIntent?.restaurants)
    ? continuationIntent.restaurants
    : [];
  const initialRestaurants = Array.isArray(initial.intent?.restaurants) ? initial.intent.restaurants : [];
  const initialNames = initialRestaurants
    .map((restaurant) => readRecord(restaurant)?.name)
    .filter((name): name is string => typeof name === 'string' && name.trim().length > 0)
    .map((name) => name.toLowerCase());
  const staleTextTerms = ['italian', ...initialNames];
  const serializedRestaurants = JSON.stringify(continuationRestaurants).toLowerCase();
  const surfaceText = continuation.surfaceText.toLowerCase();

  for (const term of staleTextTerms) {
    if (serializedRestaurants.includes(term)) {
      findings.push(`Continuation restaurant data still contains "${term}".`);
    }
  }
  if (typeof continuationIntent?.cuisine === 'string' && /italian/i.test(continuationIntent.cuisine)) {
    findings.push('Continuation intent cuisine is still Italian.');
  }
  if (!/japanese/i.test(String(continuationIntent?.cuisine ?? ''))) {
    findings.push('Continuation intent cuisine is not Japanese.');
  }
  if (continuationRestaurants.length === 0) {
    findings.push('Continuation did not return candidate restaurants.');
  }
  if (!continuationRestaurants.every((restaurant) => /japanese/i.test(String(readRecord(restaurant)?.cuisine ?? '')))) {
    findings.push('At least one continuation restaurant is not Japanese.');
  }
  if (surfaceText.includes('italian')) {
    findings.push('Rendered continuation surface still contains Italian.');
  }

  return [...new Set(findings)];
}

function hasVisualDelta(initial: HeroEvidence, continuation: HeroEvidence) {
  return (
    initial.visualProfile !== continuation.visualProfile ||
    initial.accentPrimary !== continuation.accentPrimary ||
    initial.accentSecondary !== continuation.accentSecondary ||
    initial.surfaceMuted !== continuation.surfaceMuted ||
    initial.tone !== continuation.tone
  );
}

function hasContentDelta(initial: HeroEvidence, continuation: HeroEvidence) {
  return (
    /italian/i.test(initial.surfaceText) &&
    /japanese/i.test(continuation.surfaceText) &&
    initial.directiveRationale !== continuation.directiveRationale
  );
}

function hasLayoutDelta(initial: HeroEvidence, continuation: HeroEvidence) {
  return (
    initial.density !== continuation.density ||
    initial.grouping !== continuation.grouping ||
    initial.prioritySections !== continuation.prioritySections
  );
}

function findFailureReasons({
  initial,
  continuation,
  visualDelta,
  contentDelta,
  layoutDelta,
  staleContentFindings,
  generateMs,
  editContinuationMs,
}: {
  initial: HeroEvidence;
  continuation: HeroEvidence;
  visualDelta: boolean;
  contentDelta: boolean;
  layoutDelta: boolean;
  staleContentFindings: string[];
  generateMs: number;
  editContinuationMs: number;
}) {
  const failures: string[] = [];
  if (initial.transport !== 'loopback-http' || continuation.transport !== 'loopback-http') {
    failures.push(`Directive transport must be loopback-http; observed ${initial.transport} -> ${continuation.transport}.`);
  }
  if (initial.directiveMode !== 'model-directed' || continuation.directiveMode !== 'model-directed') {
    failures.push(`Directive mode must be model-directed; observed ${initial.directiveMode} -> ${continuation.directiveMode}.`);
  }
  if (continuation.continuationCoherence === 'recovered-redacted') {
    failures.push('Continuation entered recovered-redacted degraded mode.');
  }
  if (staleContentFindings.length > 0) {
    failures.push(...staleContentFindings);
  }
  if (!visualDelta) {
    failures.push('No visual directive delta was detected after the Japanese edit.');
  }
  if (!contentDelta) {
    failures.push('No content/framing delta was detected after the Japanese edit.');
  }
  if (!layoutDelta) {
    failures.push('No layout directive delta was detected after the Japanese edit.');
  }
  if (generateMs > 3000) {
    failures.push(`Warm generate path exceeded target: ${generateMs}ms > 3000ms.`);
  }
  if (editContinuationMs > 5000) {
    failures.push(`Warm continuation path exceeded hard fail threshold: ${editContinuationMs}ms > 5000ms.`);
  }
  return failures;
}

function scoreHero({
  visualDelta,
  contentDelta,
  layoutDelta,
  staleContentFindings,
  initial,
  continuation,
  generateMs,
  editContinuationMs,
}: {
  visualDelta: boolean;
  contentDelta: boolean;
  layoutDelta: boolean;
  staleContentFindings: string[];
  initial: HeroEvidence;
  continuation: HeroEvidence;
  generateMs: number;
  editContinuationMs: number;
}) {
  const categories = [
    initial.directiveMode === 'model-directed' && continuation.directiveMode === 'model-directed' ? 3 : 0,
    initial.transport === 'loopback-http' && continuation.transport === 'loopback-http' ? 3 : 0,
    staleContentFindings.length === 0 ? 3 : 0,
    continuation.continuationCoherence === 'coherent' || continuation.continuationCoherence === 'repaired' ? 3 : 0,
    visualDelta ? 3 : 1,
    contentDelta ? 3 : 1,
    layoutDelta ? 3 : 1,
    generateMs <= 3000 && editContinuationMs <= 2000 ? 3 : generateMs <= 8000 && editContinuationMs <= 5000 ? 2 : 1,
  ];
  return Math.round((categories.reduce((sum, value) => sum + value, 0) / categories.length) * 100) / 100;
}

async function applyHeroBaselineComparison(result: HeroProofResult) {
  const baselinePath = resolve(process.env.HERO_PROOF_BASELINE_PATH?.trim() || defaultBaselinePath);
  const baseline = await readHeroBaseline(baselinePath);
  const comparison = compareHeroBaseline(result, baseline, baselinePath);
  result.baselineComparison = comparison;
  if (comparison.status === 'fail') {
    result.failureReasons = [...result.failureReasons, ...comparison.failures];
    result.passed = false;
  }
}

async function readHeroBaseline(baselinePath: string): Promise<HeroProofBaseline> {
  const raw = await readFile(baselinePath, 'utf8');
  const parsed = JSON.parse(raw) as HeroProofBaseline;
  if (parsed.kind !== 'a2ui_hero_baseline') {
    throw new Error(`Hero baseline at ${baselinePath} is not an a2ui_hero_baseline.`);
  }
  return parsed;
}

function compareHeroBaseline(
  result: HeroProofResult,
  baseline: HeroProofBaseline,
  baselinePath: string,
): HeroBaselineComparison {
  const checks: HeroBaselineCheck[] = [];
  const required = baseline.required;

  checks.push(compareMinimum('score', 'Hero score', result.score, required.scoreMin));
  checks.push(compareEqual('initial-directive-mode', 'Initial directive mode', result.initialDirectiveMode, required.initialDirectiveMode));
  checks.push(compareEqual('continuation-directive-mode', 'Continuation directive mode', result.continuationDirectiveMode, required.continuationDirectiveMode));
  checks.push(compareEqual('initial-transport', 'Initial directive transport', result.initialTransport, required.initialTransport));
  checks.push(compareEqual('continuation-transport', 'Continuation directive transport', result.continuationTransport, required.continuationTransport));
  checks.push(compareEqualWarning('initial-visual-profile', 'Initial visual profile', result.initialVisualProfile, required.initialVisualProfile));
  checks.push(compareEqualWarning('continuation-visual-profile', 'Continuation visual profile', result.continuationVisualProfile, required.continuationVisualProfile));
  checks.push(compareOneOf(
    'continuation-status',
    'Continuation coherence',
    result.evidence.continuation.continuationCoherence,
    required.continuationStatuses,
  ));
  checks.push(compareBoolean('visual-delta', 'Visual delta', result.visualDelta, required.visualDelta));
  checks.push(compareBoolean('content-delta', 'Content delta', result.contentDelta, required.contentDelta));
  checks.push(compareBoolean('layout-delta', 'Layout delta', result.layoutDelta, required.layoutDelta));
  checks.push(compareMaximum(
    'stale-content',
    'Stale content findings',
    result.staleContentFindings.length,
    required.staleContentFindingsMax,
  ));

  const latencyValues = {
    ajkitProfileMs: result.warmupLatency.ajkitProfileMs,
    ajkitInitialDirectiveMs: result.warmupLatency.ajkitInitialDirectiveMs,
    ajkitContinuationDirectiveMs: result.warmupLatency.ajkitContinuationDirectiveMs,
    appInitialGenerateMs: result.warmupLatency.appInitialGenerateMs,
    appContinuationMs: result.warmupLatency.appContinuationMs,
    generateMs: result.latency.generateMs,
    editContinuationMs: result.latency.editContinuationMs,
  };
  for (const [id, budget] of Object.entries(baseline.latency)) {
    const actual = latencyValues[id as keyof typeof latencyValues];
    if (typeof actual === 'number') {
      checks.push(compareLatency(id, latencyCheckLabel(id), actual, budget.baselineMs, budget.maxMs));
    }
  }

  const failures = checks
    .filter((check) => check.status === 'fail')
    .map((check) => check.message ?? `${check.label} failed baseline comparison.`);
  const warnings = checks
    .filter((check) => check.status === 'warn')
    .map((check) => check.message ?? `${check.label} exceeded observed baseline.`);

  return {
    baselinePath,
    baselineLabel: baseline.label,
    status: failures.length > 0 ? 'fail' : warnings.length > 0 ? 'warn' : 'pass',
    failures,
    warnings,
    checks,
  };
}

function compareEqual(
  id: string,
  label: string,
  actual: string | null,
  expected: string,
): HeroBaselineCheck {
  const passed = actual === expected;
  return {
    id,
    label,
    actual,
    expected,
    status: passed ? 'pass' : 'fail',
    message: passed ? undefined : `${label} changed: ${actual ?? 'none'} !== ${expected}.`,
  };
}

function compareEqualWarning(
  id: string,
  label: string,
  actual: string | null,
  expected: string,
): HeroBaselineCheck {
  const passed = actual === expected;
  return {
    id,
    label,
    actual,
    expected,
    status: passed ? 'pass' : 'warn',
    message: passed ? undefined : `${label} drifted from observed baseline: ${actual ?? 'none'} !== ${expected}.`,
  };
}

function compareOneOf(
  id: string,
  label: string,
  actual: string | null,
  expected: string[],
): HeroBaselineCheck {
  const passed = actual !== null && expected.includes(actual);
  return {
    id,
    label,
    actual,
    expected,
    status: passed ? 'pass' : 'fail',
    message: passed ? undefined : `${label} changed: ${actual ?? 'none'} not in ${expected.join(', ')}.`,
  };
}

function compareBoolean(
  id: string,
  label: string,
  actual: boolean,
  expected: boolean,
): HeroBaselineCheck {
  const passed = actual === expected;
  return {
    id,
    label,
    actual,
    expected,
    status: passed ? 'pass' : 'fail',
    message: passed ? undefined : `${label} changed: ${String(actual)} !== ${String(expected)}.`,
  };
}

function compareMinimum(
  id: string,
  label: string,
  actual: number,
  min: number,
): HeroBaselineCheck {
  const passed = actual >= min;
  return {
    id,
    label,
    actual,
    expected: min,
    status: passed ? 'pass' : 'fail',
    message: passed ? undefined : `${label} fell below baseline: ${actual} < ${min}.`,
  };
}

function compareMaximum(
  id: string,
  label: string,
  actual: number,
  max: number,
): HeroBaselineCheck {
  const passed = actual <= max;
  return {
    id,
    label,
    actual,
    max,
    status: passed ? 'pass' : 'fail',
    message: passed ? undefined : `${label} exceeded baseline maximum: ${actual} > ${max}.`,
  };
}

function compareLatency(
  id: string,
  label: string,
  actual: number,
  baselineMs: number,
  maxMs: number,
): HeroBaselineCheck {
  const status = actual > maxMs ? 'fail' : actual > baselineMs ? 'warn' : 'pass';
  return {
    id,
    label,
    actual,
    baseline: baselineMs,
    max: maxMs,
    status,
    message:
      status === 'fail'
        ? `${label} exceeded max baseline budget: ${actual}ms > ${maxMs}ms.`
        : status === 'warn'
          ? `${label} exceeded observed baseline: ${actual}ms > ${baselineMs}ms.`
          : undefined,
  };
}

function latencyCheckLabel(id: string) {
  const labels: Record<string, string> = {
    ajkitProfileMs: 'AJKit profile warmup',
    ajkitInitialDirectiveMs: 'AJKit initial directive warmup',
    ajkitContinuationDirectiveMs: 'AJKit continuation directive warmup',
    appInitialGenerateMs: 'API initial generate warmup',
    appContinuationMs: 'API continuation warmup',
    generateMs: 'Cached browser generate',
    editContinuationMs: 'Cached browser continuation',
  };
  return labels[id] ?? id;
}

function renderBaselineConsoleSummary(comparison: HeroBaselineComparison) {
  const lines = [
    `Hero baseline ${comparison.status.toUpperCase()}: ${comparison.baselineLabel}`,
  ];
  if (comparison.failures.length > 0) {
    lines.push(...comparison.failures.map((failure) => `FAIL ${failure}`));
  }
  if (comparison.warnings.length > 0) {
    lines.push(...comparison.warnings.map((warning) => `WARN ${warning}`));
  }
  return `${lines.join('\n')}\n`;
}

function readRecord(value: unknown): Record<string, unknown> | undefined {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
    ? value as Record<string, unknown>
    : undefined;
}

async function ensureAjkitLoopback() {
  const endpoint = resolveAjkitLoopbackEndpoint();
  if (await probeAjkitLoopback(endpoint)) {
    return { close: async () => {} };
  }

  const ajkitRoot = resolveAjkitRoot();
  const url = new URL(endpoint);
  const child = spawn('npm', ['--prefix', ajkitRoot, 'run', 'mcp:local'], {
    cwd: ajkitRoot,
    env: {
      ...process.env,
      JUDGMENTKIT_MCP_HOST: url.hostname,
      JUDGMENTKIT_MCP_PORT: url.port || '8765',
    },
  });
  const stderr: string[] = [];
  child.stderr.on('data', (chunk: Buffer | string) => stderr.push(chunk.toString()));
  child.stdout.on('data', (chunk: Buffer | string) => process.stdout.write(`[ajkit] ${chunk.toString()}`));

  for (let attempt = 0; attempt < 40; attempt += 1) {
    if (await probeAjkitLoopback(endpoint)) {
      return {
        close: async () => closeChild(child),
      };
    }
    await delay(500);
  }

  await closeChild(child);
  throw new Error(`AJKit loopback MCP did not start at ${endpoint}. ${stderr.join('').trim()}`);
}

async function probeAjkitLoopback(endpoint: string) {
  try {
    const response = await fetch(endpoint, { method: 'GET' });
    return response.ok;
  } catch {
    return false;
  }
}

async function closeChild(child: ChildProcessWithoutNullStreams) {
  if (child.killed || child.exitCode !== null) {
    return;
  }

  child.kill('SIGTERM');
  await Promise.race([
    new Promise<void>((resolvePromise) => child.once('exit', () => resolvePromise())),
    delay(2000).then(() => {
      if (!child.killed && child.exitCode === null) {
        child.kill('SIGKILL');
      }
    }),
  ]);
}

async function startProofServer() {
  const app = createApp();
  const apiServer = await new Promise<{ close: () => Promise<void>; url: string }>((resolvePromise, reject) => {
    const server = app.listen(0, '127.0.0.1', () => {
      const address = server.address();
      if (!address || typeof address === 'string') {
        reject(new Error('API server did not expose a TCP address.'));
        return;
      }

      resolvePromise({
        url: `http://127.0.0.1:${(address as AddressInfo).port}`,
        close: () =>
          new Promise<void>((closeResolve, closeReject) => {
            server.close((error) => (error ? closeReject(error) : closeResolve()));
          }),
      });
    });
  });
  const webServer = await createServer({
    configFile: false,
    root: process.cwd(),
    plugins: [react()],
    server: {
      host: '127.0.0.1',
      port: 0,
      proxy: {
        '/api': apiServer.url,
      },
    },
  });
  await webServer.listen();

  const address = webServer.httpServer?.address();
  if (!address || typeof address === 'string') {
    throw new Error('Vite did not expose a local TCP address.');
  }

  return {
    url: `http://127.0.0.1:${address.port}`,
    close: async () => {
      await webServer.close();
      await apiServer.close();
    },
  };
}

function renderMarkdown(result: HeroProofResult, markdownPath: string) {
  const lines = [
    '# A2UI Hero Proof',
    '',
    `Generated: ${result.generatedAt}`,
    `Base URL: ${result.baseUrl}`,
    `Result: ${result.passed ? 'PASS' : 'FAIL'} (${result.score}/3)`,
    '',
    `Prompt: ${result.prompt}`,
    `Edit: ${result.edit.field} ${result.edit.from} -> ${result.edit.to}`,
    `Action: ${result.action}`,
    '',
    '| Field | Initial | Continuation |',
    '| --- | --- | --- |',
    `| Directive mode | ${result.initialDirectiveMode ?? 'none'} | ${result.continuationDirectiveMode ?? 'none'} |`,
    `| Transport | ${result.initialTransport ?? 'none'} | ${result.continuationTransport ?? 'none'} |`,
    `| Visual profile | ${result.initialVisualProfile ?? 'none'} | ${result.continuationVisualProfile ?? 'none'} |`,
    `| Tone | ${result.evidence.initial.tone ?? 'none'} | ${result.evidence.continuation.tone ?? 'none'} |`,
    `| Layout | ${result.evidence.initial.prioritySections ?? 'none'} | ${result.evidence.continuation.prioritySections ?? 'none'} |`,
    `| Continuation | none | ${result.evidence.continuation.continuationCoherence ?? 'none'} |`,
    `| Latency | ${result.latency.generateMs}ms | ${result.latency.editContinuationMs}ms |`,
    '',
    '| Warmup Metric | Latency |',
    '| --- | ---: |',
    `| AJKit profile | ${result.warmupLatency.ajkitProfileMs}ms |`,
    `| AJKit initial directive | ${result.warmupLatency.ajkitInitialDirectiveMs}ms |`,
    `| AJKit continuation directive | ${result.warmupLatency.ajkitContinuationDirectiveMs}ms |`,
    `| API initial generate | ${result.warmupLatency.appInitialGenerateMs}ms |`,
    `| API continuation | ${result.warmupLatency.appContinuationMs}ms |`,
    '',
    `Visual delta: ${result.visualDelta ? 'yes' : 'no'}`,
    `Content delta: ${result.contentDelta ? 'yes' : 'no'}`,
    `Layout delta: ${result.layoutDelta ? 'yes' : 'no'}`,
    `Stale content findings: ${result.staleContentFindings.join('; ') || 'none'}`,
    '',
    `Screenshots: [initial](${relativeAsset(result.screenshots.initial, markdownPath)}) / [continuation](${relativeAsset(result.screenshots.continuation, markdownPath)})`,
    '',
    '## Failure Reasons',
    '',
    ...(result.failureReasons.length > 0 ? result.failureReasons.map((reason) => `- ${reason}`) : ['- none']),
    '',
    '## Baseline',
    '',
    ...(result.baselineComparison
      ? [
          `Status: ${result.baselineComparison.status.toUpperCase()}`,
          `Baseline: ${result.baselineComparison.baselineLabel}`,
          `Path: ${result.baselineComparison.baselinePath}`,
          '',
          '| Check | Actual | Baseline | Max/Expected | Status |',
          '| --- | ---: | ---: | ---: | --- |',
          ...result.baselineComparison.checks.map((check) =>
            `| ${check.label} | ${formatBaselineValue(check.actual)} | ${formatBaselineValue(check.baseline ?? check.expected ?? '')} | ${formatBaselineValue(check.max ?? check.expected ?? '')} | ${check.status} |`,
          ),
          '',
          '### Baseline Warnings',
          '',
          ...(result.baselineComparison.warnings.length > 0
            ? result.baselineComparison.warnings.map((warning) => `- ${warning}`)
            : ['- none']),
          '',
          '### Baseline Failures',
          '',
          ...(result.baselineComparison.failures.length > 0
            ? result.baselineComparison.failures.map((failure) => `- ${failure}`)
            : ['- none']),
        ]
      : ['Status: not checked']),
    '',
    '## Directive Rationale',
    '',
    `Initial: ${result.evidence.initial.directiveRationale ?? 'none'}`,
    '',
    `Continuation: ${result.evidence.continuation.directiveRationale ?? 'none'}`,
  ];

  return `${lines.join('\n')}\n`;
}

function relativeAsset(assetPath: string, markdownPath: string) {
  return relative(resolve(markdownPath, '..'), assetPath);
}

function formatBaselineValue(value: string | number | boolean | string[] | null) {
  if (Array.isArray(value)) {
    return value.join(', ');
  }
  if (value === null || value === '') {
    return 'none';
  }
  return String(value);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
