import { spawn, type ChildProcessWithoutNullStreams } from 'node:child_process';
import { mkdir, writeFile } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { dirname, relative, resolve } from 'node:path';
import { setTimeout as delay } from 'node:timers/promises';
import { pathToFileURL } from 'node:url';
import { chromium, type Browser, type Page } from 'playwright-chromium';
import { createServer } from 'vite';
import react from '@vitejs/plugin-react';
import { createApp } from '../server/index';
import {
  clearAjkitResponseCaches,
  resolveAjkitLoopbackEndpoint,
  resolveAjkitRoot,
} from '../server/ajkitProfiles';
import {
  evaluateTravelProofResponse,
  travelProofActionLabels,
  travelProofApprovedActions,
  travelProofPrompt,
  type TravelProofCheck,
  type TravelProofPayload,
} from './travel-proof-assertions';

type TravelProofEvidence = {
  surfaceText: string;
  bodyText: string;
  directiveMode: string | null;
};

type TravelProofResult = {
  version: '1.0.0';
  kind: 'a2ui_travel_proof';
  generatedAt: string;
  baseUrl: string;
  prompt: string;
  approvedActions: readonly string[];
  actionLabels: readonly string[];
  warmupLatency: {
    appGenerateMs: number;
  };
  latency: {
    browserGenerateMs: number;
    apiLatencyMs: number | null;
    targetMs: number | null;
    targetStatus: string | null;
  };
  screenshots: {
    generated: string;
  };
  evidence: TravelProofEvidence;
  authorityPacket: TravelProofPayload['authorityPacket'];
  warnings: string[];
  checks: TravelProofCheck[];
  passed: boolean;
  failureReasons: string[];
};

const outputRoot = resolve('output/travel-proof');
const assetDir = resolve(outputRoot, 'assets');
const timestamp = new Date().toISOString().replace(/[:.]/g, '-');

async function main() {
  await mkdir(assetDir, { recursive: true });
  const envRestore = setTravelProofEnvironment();
  clearAjkitResponseCaches();

  const hosted = process.env.TRAVEL_PROOF_BASE_URL?.trim();
  const ajkitLoopback = await ensureAjkitLoopback();
  const proofServer = hosted ? null : await startProofServer();
  const baseUrl = hosted ?? proofServer?.url;
  if (!baseUrl) {
    throw new Error('Unable to resolve Travel proof base URL.');
  }

  let browser: Browser | undefined;
  try {
    const warmupLatency = await warmTravelPath(baseUrl);
    browser = await chromium.launch({ headless: process.env.TRAVEL_PROOF_HEADED !== '1' });
    const page = await browser.newPage({ viewport: { width: 1440, height: 940 } });
    const result = await runTravelWorkflow(page, baseUrl, warmupLatency);
    await page.close();

    const jsonPath = resolve(outputRoot, `travel-proof-${timestamp}.json`);
    const markdownPath = resolve(outputRoot, `travel-proof-${timestamp}.md`);
    await writeFile(jsonPath, `${JSON.stringify(result, null, 2)}\n`);
    await writeFile(markdownPath, renderMarkdown(result, markdownPath));

    process.stdout.write(`Travel proof report written:\n${jsonPath}\n${markdownPath}\n`);
    process.stdout.write(renderConsoleSummary(result));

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

function setTravelProofEnvironment() {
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

async function warmTravelPath(baseUrl: string) {
  const startedAt = performance.now();
  const payload = await postGenerateUi(baseUrl, {
    prompt: travelProofPrompt,
    experiment: 'travel',
    ajkitMcpEnabled: true,
  });
  if (!payload.intent) {
    throw new Error('Travel warmup generation did not return an intent.');
  }

  return {
    appGenerateMs: Math.round(performance.now() - startedAt),
  };
}

async function postGenerateUi(baseUrl: string, body: Record<string, unknown>) {
  const response = await fetch(`${baseUrl}/api/generate-ui`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
  const payload = (await response.json()) as TravelProofPayload & { error?: string };
  if (!response.ok) {
    throw new Error(`Travel proof generation failed: ${payload.error ?? response.statusText}`);
  }
  return payload;
}

async function runTravelWorkflow(
  page: Page,
  baseUrl: string,
  warmupLatency: TravelProofResult['warmupLatency'],
): Promise<TravelProofResult> {
  await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
  await page.getByLabel('Experiment mode').selectOption('travel');
  await page.locator('#prompt').fill(travelProofPrompt);
  await page.getByLabel('AJKit MCP').check();

  const responsePromise = page.waitForResponse(
    (response) => isGenerateUiResponse(response.url()) && response.request().method() === 'POST',
    { timeout: 45_000 },
  );
  const generateStarted = performance.now();
  await page.getByRole('button', { name: 'Generate' }).click();
  const apiResponse = await responsePromise;
  const payload = (await apiResponse.json()) as TravelProofPayload;

  await page.waitForFunction(
    (labels) => {
      const surfaceText = document.querySelector('.surface-frame')?.textContent ?? '';
      return labels.every((label) => surfaceText.includes(label)) && document.body.innerText.includes('profile pass');
    },
    [...travelProofActionLabels],
    { timeout: 30_000 },
  );
  const browserGenerateMs = Math.round(performance.now() - generateStarted);
  const screenshot = resolve(assetDir, `${timestamp}-travel-generated.png`);
  await page.screenshot({ path: screenshot, fullPage: false });

  const evidence = await readTravelEvidence(page);
  const evaluation = evaluateTravelProofResponse(payload, {
    ...evidence,
    browserGenerateMs,
  });

  return {
    version: '1.0.0',
    kind: 'a2ui_travel_proof',
    generatedAt: new Date().toISOString(),
    baseUrl,
    prompt: travelProofPrompt,
    approvedActions: travelProofApprovedActions,
    actionLabels: travelProofActionLabels,
    warmupLatency,
    latency: {
      browserGenerateMs,
      apiLatencyMs: typeof payload.metrics?.latencyMs === 'number' ? payload.metrics.latencyMs : null,
      targetMs: typeof payload.latencyTarget?.targetMs === 'number' ? payload.latencyTarget.targetMs : null,
      targetStatus: payload.latencyTarget?.status ?? null,
    },
    screenshots: {
      generated: screenshot,
    },
    evidence,
    authorityPacket: payload.authorityPacket,
    warnings: payload.warnings ?? [],
    checks: evaluation.checks,
    passed: evaluation.passed,
    failureReasons: evaluation.failureReasons,
  };
}

function isGenerateUiResponse(url: string) {
  try {
    return new URL(url).pathname === '/api/generate-ui';
  } catch {
    return false;
  }
}

async function readTravelEvidence(page: Page): Promise<TravelProofEvidence> {
  const surfaceFrame = page.locator('.surface-frame');
  return {
    surfaceText: await surfaceFrame.innerText(),
    bodyText: await page.locator('body').innerText(),
    directiveMode: await surfaceFrame.getAttribute('data-a2ui-directive-mode'),
  };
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

function renderMarkdown(result: TravelProofResult, markdownPath: string) {
  const lines = [
    '# A2UI Travel Proof',
    '',
    `Status: ${result.passed ? 'PASS' : 'FAIL'}`,
    '',
    `Prompt: ${result.prompt}`,
    '',
    `Screenshot: ${relativeAsset(result.screenshots.generated, markdownPath)}`,
    '',
    '## Latency',
    '',
    '| Stage | Value |',
    '| --- | ---: |',
    `| Warmup generation | ${result.warmupLatency.appGenerateMs}ms |`,
    `| Warm browser generation | ${result.latency.browserGenerateMs}ms |`,
    `| API generation | ${result.latency.apiLatencyMs ?? 'unknown'}ms |`,
    `| Target | ${result.latency.targetStatus ?? 'unknown'} / ${result.latency.targetMs ?? 'unknown'}ms |`,
    '',
    '## Checks',
    '',
    '| Check | Status |',
    '| --- | --- |',
    ...result.checks.map((check) => `| ${check.label} | ${check.status.toUpperCase()} |`),
    '',
    '## Warnings',
    '',
    ...(result.warnings.length > 0 ? result.warnings.map((warning) => `- ${warning}`) : ['- none']),
    '',
    '## Failures',
    '',
    ...(result.failureReasons.length > 0 ? result.failureReasons.map((failure) => `- ${failure}`) : ['- none']),
  ];

  return `${lines.join('\n')}\n`;
}

function renderConsoleSummary(result: TravelProofResult) {
  const lines = [`Travel proof ${result.passed ? 'PASS' : 'FAIL'}`];
  if (result.failureReasons.length > 0) {
    lines.push(...result.failureReasons.map((failure) => `FAIL ${failure}`));
  }
  if (result.warnings.length > 0) {
    lines.push(...result.warnings.map((warning) => `WARN ${warning}`));
  }
  return `${lines.join('\n')}\n`;
}

function relativeAsset(assetPath: string, markdownPath: string) {
  return relative(dirname(markdownPath), assetPath);
}

if (process.argv[1] && import.meta.url === pathToFileURL(resolve(process.argv[1])).href) {
  main().catch((error) => {
    console.error(error);
    process.exitCode = 1;
  });
}
