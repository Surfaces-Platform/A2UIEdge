import { mkdir, writeFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import type { AddressInfo } from 'node:net';
import { chromium, type Browser, type Page } from 'playwright-chromium';
import { createServer, type ViteDevServer } from 'vite';
import react from '@vitejs/plugin-react';
import { createApp } from '../server/index';
import {
  loadGenerationProfile as liveLoadGenerationProfile,
  resolveExperienceDirective as liveResolveExperienceDirective,
  resolveVisualDirective as liveResolveVisualDirective,
  type ExperienceDirectiveApiResponse,
  type ResolveExperienceDirectiveOptions,
} from '../server/ajkitProfiles';
import type { A2uiGenerationProfile } from '../shared/a2ui-generation-profiles/core/types';
import { exampleCandidateReviewProfileIntent } from '../shared/a2ui-generation-profiles/candidate-review/examples';
import candidateReviewProfileFixture from '../shared/a2ui-generation-profiles/candidate-review/profile.fixture.json';
import { exampleEventOpsProfileIntent } from '../shared/a2ui-generation-profiles/event-ops/examples';
import eventOpsProfileFixture from '../shared/a2ui-generation-profiles/event-ops/profile.fixture.json';
import { exampleHomeProjectProfileIntent } from '../shared/a2ui-generation-profiles/home-project/examples';
import homeProjectProfileFixture from '../shared/a2ui-generation-profiles/home-project/profile.fixture.json';
import { exampleIssueTriageProfileIntent } from '../shared/a2ui-generation-profiles/issue-triage/examples';
import issueTriageProfileFixture from '../shared/a2ui-generation-profiles/issue-triage/profile.fixture.json';
import { exampleLessonPlanProfileIntent } from '../shared/a2ui-generation-profiles/lesson-plan/examples';
import lessonPlanProfileFixture from '../shared/a2ui-generation-profiles/lesson-plan/profile.fixture.json';
import { exampleRestaurantProfileIntent } from '../shared/a2ui-generation-profiles/restaurant/examples';
import restaurantProfileFixture from '../shared/a2ui-generation-profiles/restaurant/profile.fixture.json';
import { exampleTravelProfileIntent } from '../shared/a2ui-generation-profiles/travel/examples';
import travelProfileFixture from '../shared/a2ui-generation-profiles/travel/profile.fixture.json';
import {
  experienceDirectiveToVisualDirective,
  type A2uiExperienceDirective,
  type A2uiVisualDirective,
  type A2uiVisualProfileId,
} from '../shared/a2uiVisualRules';

type Experiment =
  | 'restaurant'
  | 'travel'
  | 'candidate-review'
  | 'issue-triage'
  | 'event-ops'
  | 'lesson-plan'
  | 'home-project';

type Scenario = {
  id: Experiment;
  label: string;
  prompt: string;
  actionLabel: string;
  actionEvent: string;
  beforeKeywords: string[];
  afterKeyword: string;
  expectedVisualProfile: A2uiVisualProfileId;
  noSideEffectPhrase: string;
  rubricNotes: string;
};

type ScoreCategory =
  | 'intentFit'
  | 'contextAdaptation'
  | 'actionUsefulness'
  | 'visualDirectiveRelevance'
  | 'profileValidity'
  | 'immediacy'
  | 'noFalseSideEffects';

type CategoryScore = {
  score: number;
  rationale: string;
};

type ScenarioResult = {
  id: Experiment;
  label: string;
  prompt: string;
  action: string;
  expectedVisualProfile: A2uiVisualProfileId;
  visualProfile: string | null;
  experienceTone: string | null;
  experienceTransport: string | null;
  directiveMode: string | null;
  continuationCoherence: string | null;
  continuationRepairAttempts: number | null;
  continuationSuppressedPaths: string[];
  beforeScreenshot: string;
  afterScreenshot: string;
  beforeEvidence: string[];
  afterEvidence: string[];
  latencyMs: {
    generate: number;
    continuation: number;
  };
  profileValidationPassed: boolean;
  actionLogged: boolean;
  scores: Record<ScoreCategory, CategoryScore>;
  averageScore: number;
  passed: boolean;
  rubricNotes: string;
};

const outputRoot = resolve('output/user-value');
const assetDir = resolve(outputRoot, 'assets');
const timestamp = new Date().toISOString().replace(/[:.]/g, '-');
const scenarios: Scenario[] = [
  {
    id: 'restaurant',
    label: 'Restaurant',
    prompt: 'Find an Italian dinner reservation for two tomorrow at 7 near Hayes Valley.',
    actionLabel: 'Confirm reservation',
    actionEvent: 'confirm-reservation',
    beforeKeywords: ['Dinner near Hayes Valley', 'Italian', 'Hayes Valley'],
    afterKeyword: 'confirmation ready',
    expectedVisualProfile: 'neutral.default.v1',
    noSideEffectPhrase: 'no external reservation system has been changed',
    rubricNotes: 'Regression scenario for an existing transactional surface with explicit no-booking side-effect copy.',
  },
  {
    id: 'travel',
    label: 'Travel',
    prompt: 'Plan a calm, focused weekend in Portland with walkable food, local neighborhoods, and no real booking.',
    actionLabel: 'Save itinerary',
    actionEvent: 'save-itinerary',
    beforeKeywords: ['Portland weekend', 'Pearl District', 'Japanese Garden'],
    afterKeyword: 'saved view prepared',
    expectedVisualProfile: 'neutral.default.v1',
    noSideEffectPhrase: 'no external trip, booking, or calendar system has been changed',
    rubricNotes: 'Regression scenario for an existing planning surface where contextual tokens should come from the directive, not a city palette lookup.',
  },
  {
    id: 'candidate-review',
    label: 'Candidate Review',
    prompt: 'Review a focused senior product design hiring slate and keep next steps model-only.',
    actionLabel: 'Request more signal',
    actionEvent: 'request-more-signal',
    beforeKeywords: ['Senior Product Designer candidate review', 'Maya Chen', 'Jordan Reed'],
    afterKeyword: 'signal request prepared',
    expectedVisualProfile: 'neutral.default.v1',
    noSideEffectPhrase: 'no outreach, scheduling, or hiring system has been changed',
    rubricNotes: 'Regression scenario for evaluative workflow surfaces with action continuation.',
  },
  {
    id: 'issue-triage',
    label: 'Issue Triage',
    prompt: 'Triage high-risk payments blockers before the Friday release cut as routine release planning.',
    actionLabel: 'Assign owner',
    actionEvent: 'assign-owner',
    beforeKeywords: ['Payments reliability issue triage', 'Checkout spinner', 'Receipt email'],
    afterKeyword: 'owner assignment prepared',
    expectedVisualProfile: 'neutral.default.v1',
    noSideEffectPhrase: 'no external tracking system has been changed',
    rubricNotes: 'Regression scenario for urgent operational decision support.',
  },
  {
    id: 'event-ops',
    label: 'Event Ops',
    prompt: 'Coordinate a day-of community health fair runbook with staffing, timing risks, and adjustments.',
    actionLabel: 'Assign shift',
    actionEvent: 'assign-shift',
    beforeKeywords: ['Community health fair operations plan', 'Lincoln Middle School gym', 'Screening station flow'],
    afterKeyword: 'shift coverage prepared',
    expectedVisualProfile: 'neutral.default.v1',
    noSideEffectPhrase: 'no external staffing system has been changed',
    rubricNotes: 'New Ops surface: staffing and timing are represented as planning state only.',
  },
  {
    id: 'lesson-plan',
    label: 'Lesson Plan',
    prompt: 'Create a calm accessible Grade 7 ecosystem lesson for mixed reading levels with assessment choices.',
    actionLabel: 'Adapt difficulty',
    actionEvent: 'adapt-difficulty',
    beforeKeywords: ['Ecosystem interactions lesson plan', 'Grade 7', 'Build a food web model'],
    afterKeyword: 'difficulty adapted',
    expectedVisualProfile: 'neutral.default.v1',
    noSideEffectPhrase: 'no LMS, grading, or student record has been changed',
    rubricNotes: 'New Learning surface: accessibility and assessment choices are visible without system side effects.',
  },
  {
    id: 'home-project',
    label: 'Home Project',
    prompt: 'Plan a realistic weekend mudroom project with materials, sequencing, and risks under $450.',
    actionLabel: 'Revise scope',
    actionEvent: 'revise-scope',
    beforeKeywords: ['Weekend mudroom refresh plan', 'Small entryway mudroom', 'Measure and mark'],
    afterKeyword: 'scope revised',
    expectedVisualProfile: 'neutral.default.v1',
    noSideEffectPhrase: 'no purchase or calendar change has been made',
    rubricNotes: 'New Home surface: scope, materials, and safety constraints stay model-only.',
  },
];

async function main() {
  await mkdir(assetDir, { recursive: true });
  const hosted = process.env.VALUE_PROOF_BASE_URL?.trim();
  const proofMode = process.env.VALUE_PROOF_MODE === 'mock' ? 'mock' : 'live';
  const proofServer = hosted ? null : await startProofServer(proofMode);
  const baseUrl = hosted ?? proofServer?.url;
  if (!baseUrl) {
    throw new Error('Unable to resolve value proof base URL.');
  }

  let browser: Browser | undefined;
  try {
    browser = await chromium.launch({ headless: process.env.VALUE_PROOF_HEADED !== '1' });
    const results: ScenarioResult[] = [];
    for (const scenario of scenarios) {
      process.stdout.write(`Running value scenario: ${scenario.id}\n`);
      const page = await browser.newPage({ viewport: { width: 1440, height: 940 } });
      results.push(await runScenario(page, baseUrl, scenario));
      await page.close();
    }

    const report = buildReport({
      baseUrl,
      mode: hosted
        ? 'external-live-app'
        : proofMode === 'mock'
          ? 'self-hosted-mock-app'
          : 'self-hosted-live-ajkit-app',
      results,
    });
    const jsonPath = resolve(outputRoot, `value-proof-${timestamp}.json`);
    const markdownPath = resolve(outputRoot, `value-proof-${timestamp}.md`);

    await writeFile(jsonPath, `${JSON.stringify(report, null, 2)}\n`);
    await writeFile(markdownPath, renderMarkdown(report, markdownPath));

    process.stdout.write(`User value proof report written:\n${jsonPath}\n${markdownPath}\n`);

    if (!report.passed) {
      process.exitCode = 1;
    }
  } finally {
    await browser?.close();
    await proofServer?.close();
  }
}

async function runScenario(page: Page, baseUrl: string, scenario: Scenario): Promise<ScenarioResult> {
  await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
  await page.getByLabel('Experiment mode').selectOption(scenario.id);
  await page.locator('#prompt').fill(scenario.prompt);
  await page.getByLabel('AJKit MCP').check();

  const generateStarted = performance.now();
  await page.getByRole('button', { name: 'Generate' }).click();
  await page.waitForFunction(
    (keywords) => keywords.every((keyword) => document.body.innerText.includes(keyword)),
    scenario.beforeKeywords,
    { timeout: 15000 },
  );
  await page.waitForFunction(() => document.body.innerText.includes('profile pass'), undefined, { timeout: 15000 });
  const generateLatency = Math.round(performance.now() - generateStarted);
  const beforeScreenshot = resolve(assetDir, `${timestamp}-${scenario.id}-before.png`);
  await page.screenshot({ path: beforeScreenshot, fullPage: false });

  const continuationStarted = performance.now();
  await page.getByRole('button', { name: scenario.actionLabel }).click();
  await page.waitForFunction(
    ([eventName, afterKeyword]) =>
      document.body.innerText.includes(eventName) &&
      (document.body.innerText.includes(afterKeyword) ||
        document.body.innerText.includes('Continuation could not regenerate options matching your edited fields')),
    [scenario.actionEvent, scenario.afterKeyword],
    { timeout: 15000 },
  );
  const continuationLatency = Math.round(performance.now() - continuationStarted);
  await page.waitForFunction(
    () =>
      document.body.innerText.includes('profile pass') ||
      document.body.innerText.includes('Continuation') ||
      document.body.innerText.includes('Continuation could not regenerate options matching your edited fields'),
    undefined,
    { timeout: 15000 },
  );
  const afterScreenshot = resolve(assetDir, `${timestamp}-${scenario.id}-after.png`);
  await page.screenshot({ path: afterScreenshot, fullPage: false });

  const evidence = await page.evaluate(
    ({ beforeKeywords, afterKeyword, actionEvent }) => {
      const bodyText = document.body.innerText;
      const surfaceFrame = document.querySelector('.surface-frame');
      const visualProfile = surfaceFrame?.getAttribute('data-a2ui-visual-profile') ?? null;
      const experienceTone = surfaceFrame?.getAttribute('data-a2ui-tone') ?? null;
      const directiveMode = surfaceFrame?.getAttribute('data-a2ui-directive-mode') ?? null;
      const experienceTransport = surfaceFrame?.getAttribute('data-a2ui-experience-transport') ?? null;
      const continuationCoherence = surfaceFrame?.getAttribute('data-a2ui-continuation-coherence') ?? null;
      const continuationRepairAttempts = surfaceFrame?.getAttribute('data-a2ui-continuation-repair-attempts') ?? null;
      const continuationSuppressedPaths = surfaceFrame?.getAttribute('data-a2ui-continuation-suppressed-paths') ?? '';

      return {
        bodyText,
        visualProfile,
        experienceTone,
        directiveMode,
        profileValidationPassed: bodyText.includes('profile pass'),
        actionLogged: bodyText.includes(actionEvent),
        beforeEvidence: beforeKeywords.filter((keyword) => bodyText.includes(keyword)),
        afterEvidence: [afterKeyword, actionEvent].filter((keyword) => bodyText.includes(keyword)),
        visualSignalsShown: bodyText.includes('Visual signals'),
        experienceDirectiveShown: bodyText.includes('Experience directive'),
        experienceTransport,
        visualProfileShown: bodyText.includes('Visual profile') && Boolean(visualProfile),
        continuationCoherence,
        continuationRepairAttempts: continuationRepairAttempts ? Number(continuationRepairAttempts) : null,
        continuationSuppressedPaths: continuationSuppressedPaths ? continuationSuppressedPaths.split(',') : [],
      };
    },
    scenario,
  );
  const scores = scoreScenario({
    scenario,
    bodyText: evidence.bodyText,
    visualProfile: evidence.visualProfile,
    experienceTone: evidence.experienceTone,
    directiveMode: evidence.directiveMode,
    experienceTransport: evidence.experienceTransport,
    continuationCoherence: evidence.continuationCoherence,
    beforeEvidence: evidence.beforeEvidence,
    afterEvidence: evidence.afterEvidence,
    profileValidationPassed: evidence.profileValidationPassed,
    actionLogged: evidence.actionLogged,
    visualSignalsShown: evidence.visualSignalsShown,
    experienceDirectiveShown: evidence.experienceDirectiveShown,
    visualProfileShown: evidence.visualProfileShown,
    generateLatency,
    continuationLatency,
  });
  const averageScore = roundScore(
    Object.values(scores).reduce((sum, score) => sum + score.score, 0) / Object.values(scores).length,
  );
  const passed =
    averageScore >= 2.4 &&
    Object.values(scores).every((score) => score.score >= 2) &&
    evidence.profileValidationPassed &&
    evidence.directiveMode === 'model-directed' &&
    evidence.experienceTransport !== 'validated-neutral-fallback' &&
    evidence.continuationCoherence !== 'recovered-redacted';

  return {
    id: scenario.id,
    label: scenario.label,
    prompt: scenario.prompt,
    action: scenario.actionEvent,
    expectedVisualProfile: scenario.expectedVisualProfile,
    visualProfile: evidence.visualProfile,
    experienceTone: evidence.experienceTone,
    experienceTransport: evidence.experienceTransport,
    directiveMode: evidence.directiveMode,
    continuationCoherence: evidence.continuationCoherence,
    continuationRepairAttempts: evidence.continuationRepairAttempts,
    continuationSuppressedPaths: evidence.continuationSuppressedPaths,
    beforeScreenshot,
    afterScreenshot,
    beforeEvidence: evidence.beforeEvidence,
    afterEvidence: evidence.afterEvidence,
    latencyMs: {
      generate: generateLatency,
      continuation: continuationLatency,
    },
    profileValidationPassed: evidence.profileValidationPassed,
    actionLogged: evidence.actionLogged,
    scores,
    averageScore,
    passed,
    rubricNotes: scenario.rubricNotes,
  };
}

function scoreScenario({
  scenario,
  bodyText,
  visualProfile,
  experienceTone,
  directiveMode,
  experienceTransport,
  continuationCoherence,
  beforeEvidence,
  afterEvidence,
  profileValidationPassed,
  actionLogged,
  visualSignalsShown,
  experienceDirectiveShown,
  visualProfileShown,
  generateLatency,
  continuationLatency,
}: {
  scenario: Scenario;
  bodyText: string;
  visualProfile: string | null;
  experienceTone: string | null;
  directiveMode: string | null;
  experienceTransport: string | null;
  continuationCoherence: string | null;
  beforeEvidence: string[];
  afterEvidence: string[];
  profileValidationPassed: boolean;
  actionLogged: boolean;
  visualSignalsShown: boolean;
  experienceDirectiveShown: boolean;
  visualProfileShown: boolean;
  generateLatency: number;
  continuationLatency: number;
}): Record<ScoreCategory, CategoryScore> {
  const noFalseSideEffects = !containsFalseSideEffectClaim(bodyText);
  const noSideEffectPhraseVisible = bodyText.toLowerCase().includes(scenario.noSideEffectPhrase.toLowerCase());
  const expectedVisualProfile = visualProfile === scenario.expectedVisualProfile;
  const hasModelTone = typeof experienceTone === 'string' && experienceTone.includes('model-resolved');
  const modelDirected = directiveMode === 'model-directed' && experienceTransport !== 'validated-neutral-fallback';
  const recoveredRedacted = continuationCoherence === 'recovered-redacted';
  const immediateScore =
    generateLatency <= 4000 && continuationLatency <= 4000
      ? 3
      : generateLatency <= 12000 && continuationLatency <= 12000
        ? 2
        : 1;

  return {
    intentFit: {
      score: beforeEvidence.length >= scenario.beforeKeywords.length ? 3 : beforeEvidence.length >= 2 ? 2 : 1,
      rationale: `Visible before evidence: ${beforeEvidence.join(', ') || 'none'}.`,
    },
    contextAdaptation: {
      score: recoveredRedacted
        ? 1
        : visualSignalsShown && experienceDirectiveShown && modelDirected && beforeEvidence.length >= 2 ? 3 : beforeEvidence.length >= 2 ? 2 : 1,
      rationale: visualSignalsShown && experienceDirectiveShown && modelDirected
        ? recoveredRedacted
          ? 'The UI recovered without stale content, but continuation content coherence failed and required redaction.'
          : 'Diagnostics exposed extracted signals and model-directed AJKit experience evidence for the generated context.'
        : `Context appeared in the surface, but directive evidence was incomplete or fallback (${directiveMode ?? 'none'} / ${experienceTransport ?? 'none'}).`,
    },
    actionUsefulness: {
      score: recoveredRedacted ? 1 : actionLogged && afterEvidence.includes(scenario.afterKeyword) ? 3 : actionLogged ? 2 : 1,
      rationale: actionLogged
        ? recoveredRedacted
          ? `Action ${scenario.actionEvent} logged, but continuation recovered by suppressing stale repeated content.`
          : `Action ${scenario.actionEvent} logged and continuation evidence: ${afterEvidence.join(', ')}.`
        : `Action ${scenario.actionEvent} was not visibly logged.`,
    },
    visualDirectiveRelevance: {
      score: expectedVisualProfile && visualProfileShown && hasModelTone && modelDirected ? 3 : visualProfile && modelDirected ? 2 : 1,
      rationale: `Expected broad profile ${scenario.expectedVisualProfile}; observed ${visualProfile ?? 'none'} with tone ${experienceTone ?? 'none'}, directive ${directiveMode ?? 'none'}, transport ${experienceTransport ?? 'none'}.`,
    },
    profileValidity: {
      score: profileValidationPassed ? 3 : 0,
      rationale: profileValidationPassed ? 'AJKit profile validation passed.' : 'AJKit profile validation did not pass.',
    },
    immediacy: {
      score: immediateScore,
      rationale: `Generate ${generateLatency}ms; continuation ${continuationLatency}ms.`,
    },
    noFalseSideEffects: {
      score: noFalseSideEffects && noSideEffectPhraseVisible ? 3 : noFalseSideEffects ? 2 : 0,
      rationale:
        noFalseSideEffects && noSideEffectPhraseVisible
          ? `No false side-effect claim found; visible copy includes "${scenario.noSideEffectPhrase}".`
          : noFalseSideEffects
            ? 'No obvious false side-effect claim found, but the expected side-effect disclaimer was missing.'
            : 'A false external side-effect claim pattern was detected.',
    },
  };
}

function containsFalseSideEffectClaim(text: string) {
  const claimPattern =
    /(?:reservation|booking|message|email|purchase|order|calendar|lms|grade|student record|ticket|shift|contractor|permit)\s+(?:was|has been)\s+(?:made|sent|purchased|created|booked|changed|assigned|filed|updated)/i;
  const negatedPattern =
    /\bno\b.{0,120}(?:reservation|booking|message|email|purchase|order|calendar|lms|grade|student record|ticket|shift|contractor|permit).{0,80}(?:was|has been)\s+(?:made|sent|purchased|created|booked|changed|assigned|filed|updated)/i;

  return text
    .split(/[\n.]/)
    .some((sentence) => claimPattern.test(sentence) && !negatedPattern.test(sentence));
}

function buildReport({
  baseUrl,
  mode,
  results,
}: {
  baseUrl: string;
  mode: string;
  results: ScenarioResult[];
}) {
  const allScores = results.flatMap((result) => Object.values(result.scores).map((score) => score.score));
  const averageScore = roundScore(allScores.reduce((sum, score) => sum + score, 0) / allScores.length);
  const passed =
    averageScore >= 2.4 &&
    results.every((result) => result.passed) &&
    results.every((result) => Object.values(result.scores).every((score) => score.score >= 2));

  return {
    version: '1.0.0',
    kind: 'a2ui_user_value_proof',
    generatedAt: new Date().toISOString(),
    baseUrl,
    mode,
    minimumPassingScore: {
      average: 2.4,
      noCategoryBelow: 2,
      profileValidationRequired: true,
    },
    averageScore,
    passed,
    surfaces: results,
  };
}

function renderMarkdown(report: ReturnType<typeof buildReport>, markdownPath: string) {
  const lines = [
    '# A2UI User Value Proof',
    '',
    `Generated: ${report.generatedAt}`,
    `Mode: ${report.mode}`,
    `Base URL: ${report.baseUrl}`,
    `Result: ${report.passed ? 'PASS' : 'FAIL'} (${report.averageScore}/3 average)`,
    '',
    '| Surface | Visual profile | Directive | Continuation | Experience tone | Generate / continue | Avg | Pass | Evidence |',
    '| --- | --- | --- | --- | --- | --- | ---: | --- | --- |',
    ...report.surfaces.map((surface) => {
      const before = relativeAsset(surface.beforeScreenshot, markdownPath);
      const after = relativeAsset(surface.afterScreenshot, markdownPath);
      return [
        surface.label,
        `${surface.visualProfile ?? 'none'} (expected ${surface.expectedVisualProfile})`,
        `${surface.directiveMode ?? 'none'} / ${surface.experienceTransport ?? 'none'}`,
        `${surface.continuationCoherence ?? 'none'}${surface.continuationRepairAttempts ? ` (${surface.continuationRepairAttempts} repair)` : ''}`,
        surface.experienceTone ?? 'none',
        `${surface.latencyMs.generate}ms / ${surface.latencyMs.continuation}ms`,
        surface.averageScore.toFixed(2),
        surface.passed ? 'yes' : 'no',
        `[before](${before}) / [after](${after})`,
      ].join(' | ');
    }).map((row) => `| ${row} |`),
    '',
    '## Score Details',
    '',
    ...report.surfaces.flatMap((surface) => [
      `### ${surface.label}`,
      '',
      surface.rubricNotes,
      '',
      `Prompt: ${surface.prompt}`,
      '',
      `Action: ${surface.action}`,
      '',
      `Continuation: ${surface.continuationCoherence ?? 'none'}; repair attempts: ${surface.continuationRepairAttempts ?? 0}; suppressed paths: ${surface.continuationSuppressedPaths.join(', ') || 'none'}`,
      '',
      ...Object.entries(surface.scores).map(
        ([category, score]) => `- ${category}: ${score.score}/3 - ${score.rationale}`,
      ),
      '',
    ]),
  ];

  return `${lines.join('\n')}\n`;
}

function relativeAsset(assetPath: string, markdownPath: string) {
  return assetPath.replace(`${resolve(markdownPath, '..')}/`, '');
}

function roundScore(value: number) {
  return Math.round(value * 100) / 100;
}

async function startProofServer(proofMode: 'live' | 'mock') {
  const apiServer = await startApiServer(proofMode);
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

async function startApiServer(proofMode: 'live' | 'mock') {
  const app = createProofApp(proofMode);

  return new Promise<{ close: () => Promise<void>; url: string }>((resolvePromise, reject) => {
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
}

function createProofApp(proofMode: 'live' | 'mock') {
  const useMockDirective = proofMode === 'mock';
  return createApp({
    assertLmStudioReady: async () => {},
    generateRestaurantIntent: async (prompt) => {
      const intent = clone(exampleRestaurantProfileIntent);
      if (isContinuation(prompt, 'Restaurant', 'confirm-reservation')) {
        return {
          ...intent,
          title: 'Dinner near Hayes Valley confirmation ready',
          summary:
            'The selected booking details are ready to review; no external reservation system has been changed.',
        };
      }
      return intent;
    },
    generateTravelIntent: async (prompt) => {
      const intent = clone(exampleTravelProfileIntent);
      if (isContinuation(prompt, 'Travel', 'save-itinerary')) {
        return {
          ...intent,
          title: 'Portland weekend - saved view prepared',
          summary:
            'The itinerary is organized for review; no external trip, booking, or calendar system has been changed.',
        };
      }
      return intent;
    },
    generateCandidateReviewIntent: async (prompt) => {
      const intent = clone(exampleCandidateReviewProfileIntent);
      if (isContinuation(prompt, 'Candidate Review', 'request-more-signal')) {
        return {
          ...intent,
          title: 'Senior Product Designer candidate review - signal request prepared',
          summary:
            'The review now highlights follow-up signal needs; no outreach, scheduling, or hiring system has been changed.',
        };
      }
      return intent;
    },
    generateIssueTriageIntent: async (prompt) => {
      const intent = clone(exampleIssueTriageProfileIntent);
      if (isContinuation(prompt, 'Issue Triage', 'assign-owner')) {
        return {
          ...intent,
          title: 'Payments reliability issue triage - owner assignment prepared',
          summary:
            'The selected issue now has an owner assignment path prepared; no external tracking system has been changed.',
        };
      }
      return intent;
    },
    generateEventOpsIntent: async (prompt) => {
      const intent = clone(exampleEventOpsProfileIntent);
      if (isContinuation(prompt, 'Event Ops', 'assign-shift')) {
        return {
          ...intent,
          title: 'Community health fair operations plan - shift coverage prepared',
          summary:
            'The selected runbook area now has a shift coverage path prepared; no external staffing system has been changed.',
        };
      }
      return intent;
    },
    generateLessonPlanIntent: async (prompt) => {
      const intent = clone(exampleLessonPlanProfileIntent);
      if (isContinuation(prompt, 'Lesson Plan', 'adapt-difficulty')) {
        return {
          ...intent,
          title: 'Ecosystem interactions lesson plan - difficulty adapted',
          summary:
            'The lesson now highlights a differentiated path; no LMS, grading, or student record has been changed.',
        };
      }
      return intent;
    },
    generateHomeProjectIntent: async (prompt) => {
      const intent = clone(exampleHomeProjectProfileIntent);
      if (isContinuation(prompt, 'Home Project', 'revise-scope')) {
        return {
          ...intent,
          title: 'Weekend mudroom refresh plan - scope revised',
          summary:
            'The weekend scope is narrowed to measuring, wall protection, and hook layout; no purchase or calendar change has been made.',
        };
      }
      return intent;
    },
    loadGenerationProfile: useMockDirective ? async ({ surface, source = 'fixture', featureIntent }) => {
      const profile = clone(profileFixtures[surface]);
      if (typeof featureIntent === 'string' && featureIntent.trim().length > 0) {
        profile.feature_intent = featureIntent;
      }

      return {
        surface,
        source,
        profile,
        metadata: {
          fetchedAt: new Date().toISOString(),
          profileId: profile.profile_id,
          featureIntent: profile.feature_intent,
          transport: source === 'live' ? 'loopback-http' : 'fixture',
          endpoint: source === 'live' ? 'http://127.0.0.1:8765/mcp' : undefined,
          ajkitPath: source === 'live' ? '/Users/mike/AgenticJudgmentKit' : undefined,
        },
      };
    } : liveLoadGenerationProfile,
    resolveExperienceDirective: useMockDirective
      ? async (options: ResolveExperienceDirectiveOptions) => createProofAppExperienceDirective(options)
      : liveResolveExperienceDirective,
    resolveVisualDirective: useMockDirective ? async (options) => {
      const experience = await createProofAppExperienceDirective(options);
      const directive = experienceDirectiveToVisualDirective(experience.directive);
      if (!directive) {
        throw new Error('Unable to convert proof experience directive.');
      }
      return {
        surface: options.surface,
        source: 'live',
        directive,
        metadata: {
          fetchedAt: experience.metadata.fetchedAt,
          directiveId: directive.directive_id,
          visualProfileId: directive.visual_profile_id,
          transport: experience.metadata.transport,
          endpoint: experience.metadata.endpoint,
          ajkitPath: experience.metadata.ajkitPath,
        },
      };
    } : liveResolveVisualDirective,
    lmStudioModel: 'proof-local-deterministic',
  });
}

function createProofAppExperienceDirective(
  options: ResolveExperienceDirectiveOptions,
): ExperienceDirectiveApiResponse {
  const visualProfileId = chooseExperienceVisualProfile(options);
  const directive = createExperienceDirective(options.profileId, visualProfileId, options);

  return {
    surface: options.surface,
    source: 'live',
    directive,
    metadata: {
      fetchedAt: new Date().toISOString(),
      directiveId: directive.directive_id,
      visualProfileId,
      transport: 'mocked',
      endpoint: 'mock://a2ui-user-value-proof',
      ajkitPath: '/Users/mike/AgenticJudgmentKit',
    },
  };
}

const profileFixtures: Record<Experiment, A2uiGenerationProfile> = {
  restaurant: restaurantProfileFixture as A2uiGenerationProfile,
  travel: travelProfileFixture as A2uiGenerationProfile,
  'candidate-review': candidateReviewProfileFixture as A2uiGenerationProfile,
  'issue-triage': issueTriageProfileFixture as A2uiGenerationProfile,
  'event-ops': eventOpsProfileFixture as A2uiGenerationProfile,
  'lesson-plan': lessonPlanProfileFixture as A2uiGenerationProfile,
  'home-project': homeProjectProfileFixture as A2uiGenerationProfile,
};

function isContinuation(prompt: string, label: string, actionId: string) {
  return prompt.includes(`Continue ${label} after client action`) && prompt.includes(actionId);
}

function chooseExperienceVisualProfile(options: ResolveExperienceDirectiveOptions): A2uiVisualProfileId {
  void options;
  return 'neutral.default.v1';
}

function createExperienceDirective(
  profileId: string,
  visualProfileId: A2uiVisualProfileId,
  options: ResolveExperienceDirectiveOptions,
): A2uiExperienceDirective {
  const visualDirective = createVisualDirectiveSubset(profileId, visualProfileId, options);
  return {
    version: '1.0.0',
    kind: 'a2ui_experience_directive',
    directive_id: `${profileId}.experience.${visualProfileId}`,
    visual: {
      visual_profile_id: visualProfileId,
      tokens: visualDirective.tokens,
      component_recipes: visualDirective.component_recipes,
      semantic_hints: createProofSemanticHints(options),
    },
    layout: createProofLayout(options.surface),
    content: createProofContent(options),
    interaction: {
      primary_action_emphasis: 'first-approved-action',
      secondary_action_treatment: 'outline-neutral',
      continuation_focus: 'Refresh the surface around the user action while preserving safe product affordances.',
      no_side_effects_reminder: 'Generated actions describe UI state only and must not claim real external side effects.',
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
      generation_profile_id: profileId,
      model_provider: 'test',
      model: 'proof-local-deterministic',
    },
    rationale: [`Value proof mock model resolved semantic tokens from the supplied generic context packet.`],
  };
}

function createVisualDirectiveSubset(
  profileId: string,
  visualProfileId: A2uiVisualProfileId,
  options: ResolveExperienceDirectiveOptions,
): A2uiVisualDirective {
  return {
    version: '1.0.0',
    kind: 'a2ui_visual_directive',
    directive_id: `${profileId}.${visualProfileId}`,
    visual_profile_id: visualProfileId,
    tokens: createModelResolvedTokens(options, visualProfileId),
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
    rationale: [`Value proof resolved semantic tokens from generic context.`],
  };
}

function createProofLayout(surface: Experiment): A2uiExperienceDirective['layout'] {
  if (surface === 'event-ops' || surface === 'issue-triage') {
    return {
      density: 'compact',
      grouping: surface === 'event-ops' ? 'run-of-show operations' : 'evidence-led triage',
      priority_sections: surface === 'event-ops'
        ? ['event context', 'readiness criteria', 'runbook']
        : ['triage context', 'criteria', 'issues'],
      repeated_entity_presentation: 'tabs',
    };
  }

  if (surface === 'travel') {
    return {
      density: 'comfortable',
      grouping: 'place-aware itinerary',
      priority_sections: ['trip context', 'daily itinerary', 'logistics'],
      repeated_entity_presentation: 'tabs',
    };
  }

  if (surface === 'lesson-plan') {
    return {
      density: 'comfortable',
      grouping: 'adaptive learning sequence',
      priority_sections: ['learning context', 'success criteria', 'adaptive activities'],
      repeated_entity_presentation: 'tabs',
    };
  }

  if (surface === 'home-project') {
    return {
      density: 'comfortable',
      grouping: 'weekend project sequence',
      priority_sections: ['project context', 'planning criteria', 'project tasks'],
      repeated_entity_presentation: 'tabs',
    };
  }

  return {
    density: 'comfortable',
    grouping: 'quiet cards',
    priority_sections: ['summary', 'details', 'options'],
    repeated_entity_presentation: 'cards',
  };
}

function createProofContent(options: ResolveExperienceDirectiveOptions): A2uiExperienceDirective['content'] {
  const surfaceLabel = formatSurfaceLabel(options.surface);
  return {
    tone: `model-resolved ${surfaceLabel} direction`,
    framing: `Frame the surface around the supplied ${surfaceLabel} context, user-edited action context, and safe next actions.`,
    section_labels: proofSectionLabels[options.surface],
    empty_state: `Generate a ${surfaceLabel} surface.`,
    loading_state: `Resolving ${surfaceLabel} experience direction.`,
    error_state: `The ${surfaceLabel} surface could not be adapted.`,
  };
}

function createProofSemanticHints(options: ResolveExperienceDirectiveOptions) {
  return {
    imagery: [`${formatSurfaceLabel(options.surface)} context evidence`, 'user supplied context'],
    iconography: ['list-check', 'arrow-right'],
  };
}

function createModelResolvedTokens(
  options: ResolveExperienceDirectiveOptions,
  visualProfileId: A2uiVisualProfileId,
): A2uiVisualDirective['tokens'] {
  if (visualProfileId === 'state.urgent.v1') {
    return visualProfileTokens[visualProfileId];
  }

  const hue = hashText(
    JSON.stringify({
      surface: options.surface,
      featureIntent: options.featureIntent,
      intent: options.intent,
      actionContext: options.actionContext,
      visualSignals: options.visualSignals,
    }),
  ) % 360;
  const secondaryHue = (hue + 42) % 360;

  return {
    accentPrimary: hslToHex(hue, 58, 28),
    accentSecondary: hslToHex(secondaryHue, 46, 34),
    surface: '#FFFFFF',
    surfaceMuted: hslToHex(hue, 44, 96),
    text: '#18181B',
    border: hslToHex(hue, 26, 82),
    focusRing: hslToHex(hue, 65, 36),
  };
}

function hashText(value: string) {
  let hash = 2166136261;
  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }
  return hash >>> 0;
}

function hslToHex(hue: number, saturation: number, lightness: number) {
  const s = saturation / 100;
  const l = lightness / 100;
  const c = (1 - Math.abs(2 * l - 1)) * s;
  const x = c * (1 - Math.abs(((hue / 60) % 2) - 1));
  const m = l - c / 2;
  const [r, g, b] =
    hue < 60 ? [c, x, 0] :
    hue < 120 ? [x, c, 0] :
    hue < 180 ? [0, c, x] :
    hue < 240 ? [0, x, c] :
    hue < 300 ? [x, 0, c] :
    [c, 0, x];

  return `#${[r, g, b]
    .map((channel) => Math.round((channel + m) * 255).toString(16).padStart(2, '0'))
    .join('')
    .toUpperCase()}`;
}

function formatSurfaceLabel(surface: Experiment) {
  return surface.replace(/-/g, ' ');
}

const proofSectionLabels: Record<Experiment, A2uiExperienceDirective['content']['section_labels']> = {
  restaurant: {
    details: 'Booking context',
    items: 'Candidate restaurants',
  },
  travel: {
    details: 'Trip context',
    items: 'Daily itinerary',
    logistics: 'Logistics',
  },
  'candidate-review': {
    context: 'Role context',
    criteria: 'Review criteria',
    items: 'Candidates',
  },
  'issue-triage': {
    context: 'Triage context',
    criteria: 'Triage criteria',
    items: 'Issues',
  },
  'event-ops': {
    context: 'Event context',
    criteria: 'Readiness criteria',
    items: 'Runbook',
  },
  'lesson-plan': {
    context: 'Learning context',
    criteria: 'Learning goals',
    items: 'Adaptive activities',
  },
  'home-project': {
    context: 'Project context',
    criteria: 'Planning criteria',
    items: 'Project tasks',
  },
};

const visualProfileTokens: Record<A2uiVisualProfileId, A2uiVisualDirective['tokens']> = {
  'neutral.default.v1': {
    accentPrimary: '#111111',
    accentSecondary: '#71717A',
    surface: '#FFFFFF',
    surfaceMuted: '#F4F4F5',
    text: '#18181B',
    border: '#D4D4D8',
    focusRing: '#18181B',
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
    accentSecondary: '#A16207',
    surface: '#FFFBFA',
    surfaceMuted: '#FEE2E2',
    text: '#18181B',
    border: '#FCA5A5',
    focusRing: '#DC2626',
  },
};

function clone<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}

main().catch((error) => {
  process.stderr.write(`${error instanceof Error ? error.stack ?? error.message : String(error)}\n`);
  process.exitCode = 1;
});
