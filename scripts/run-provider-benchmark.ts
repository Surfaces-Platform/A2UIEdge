import { mkdir, writeFile } from 'node:fs/promises';
import type { AddressInfo } from 'node:net';
import { resolve } from 'node:path';
import { createApp } from '../server/index';
import { travelProofActionLabels } from './travel-proof-assertions';

type Provider = 'codex-cli' | 'lmstudio';

type BenchmarkScenario = {
  experiment: 'restaurant' | 'travel';
  prompt: string;
  requiredActions: string[];
};

type BenchmarkRun = {
  provider: Provider;
  model: string;
  experiment: BenchmarkScenario['experiment'];
  status: 'pass' | 'fail';
  latencyMs: number | null;
  profilePass: boolean;
  authorityPacket: unknown;
  warnings: string[];
  error?: string;
  missingActions: string[];
};

type BenchmarkReport = {
  version: '1.0.0';
  kind: 'a2ui_provider_benchmark';
  generatedAt: string;
  runs: BenchmarkRun[];
  passed: boolean;
};

const outputRoot = resolve('output/provider-benchmark');
const timestamp = new Date().toISOString().replace(/[:.]/g, '-');

const scenarios: BenchmarkScenario[] = [
  {
    experiment: 'restaurant',
    prompt: 'Book a table for 2 tomorrow at 7 near Hayes Valley for Italian food.',
    requiredActions: ['Confirm reservation', 'Refine search'],
  },
  {
    experiment: 'travel',
    prompt:
      'Plan a 3-day weekend trip to Portland for two people, relaxed pace, good food and walkable neighborhoods, budget around $900.',
    requiredActions: [...travelProofActionLabels],
  },
];

async function main() {
  await mkdir(outputRoot, { recursive: true });
  const server = await startApiServer();

  try {
    const runs: BenchmarkRun[] = [];
    for (const provider of providerSelections()) {
      for (const model of modelsForProvider(provider)) {
        for (const scenario of scenarios) {
          runs.push(await runBenchmark(server.url, provider, model, scenario));
        }
      }
    }

    const report: BenchmarkReport = {
      version: '1.0.0',
      kind: 'a2ui_provider_benchmark',
      generatedAt: new Date().toISOString(),
      runs,
      passed: runs.every((run) => run.status === 'pass'),
    };
    const jsonPath = resolve(outputRoot, `provider-benchmark-${timestamp}.json`);
    const markdownPath = resolve(outputRoot, `provider-benchmark-${timestamp}.md`);
    await writeFile(jsonPath, `${JSON.stringify(report, null, 2)}\n`);
    await writeFile(markdownPath, renderMarkdown(report));

    process.stdout.write(`Provider benchmark reports written:\n${jsonPath}\n${markdownPath}\n`);
    if (!report.passed) {
      process.exitCode = 1;
    }
  } finally {
    await server.close();
  }
}

async function runBenchmark(
  baseUrl: string,
  provider: Provider,
  model: string,
  scenario: BenchmarkScenario,
): Promise<BenchmarkRun> {
  const startedAt = performance.now();
  try {
    const response = await fetch(`${baseUrl}/api/generate-ui`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt: scenario.prompt,
        experiment: scenario.experiment,
        ajkitMcpEnabled: true,
        llmProvider: provider,
        ...(provider === 'codex-cli' ? { codexModel: model } : { lmStudioModel: model }),
      }),
    });
    const payload = await response.json() as Record<string, unknown>;
    if (!response.ok) {
      throw new Error(String(payload.error ?? response.statusText));
    }

    const surfaceText = JSON.stringify(payload.a2uiMessages ?? []);
    const missingActions = scenario.requiredActions.filter((label) => !surfaceText.includes(label));
    const profileValidation = payload.profileValidation as
      | { intent?: { status?: string }; messages?: { status?: string } }
      | undefined;
    const profilePass =
      profileValidation?.intent?.status === 'pass' && profileValidation?.messages?.status === 'pass';
    const authorityPacket = payload.authorityPacket;
    const warnings = Array.isArray(payload.warnings) ? payload.warnings.map(String) : [];
    const latencyMs = typeof (payload.metrics as { latencyMs?: unknown } | undefined)?.latencyMs === 'number'
      ? (payload.metrics as { latencyMs: number }).latencyMs
      : Math.round(performance.now() - startedAt);

    return {
      provider,
      model,
      experiment: scenario.experiment,
      status: profilePass && Boolean(authorityPacket) && missingActions.length === 0 ? 'pass' : 'fail',
      latencyMs,
      profilePass,
      authorityPacket,
      warnings,
      missingActions,
    };
  } catch (error) {
    return {
      provider,
      model,
      experiment: scenario.experiment,
      status: 'fail',
      latencyMs: null,
      profilePass: false,
      authorityPacket: null,
      warnings: [],
      error: (error as Error).message,
      missingActions: [...scenario.requiredActions],
    };
  }
}

function providerSelections(): Provider[] {
  const raw = process.env.A2UI_BENCHMARK_PROVIDERS?.split(',').map((value) => value.trim()) ?? [
    'codex-cli',
    'lmstudio',
  ];
  return raw.filter((value): value is Provider => value === 'codex-cli' || value === 'lmstudio');
}

function modelsForProvider(provider: Provider) {
  const envKey = provider === 'codex-cli' ? 'A2UI_BENCHMARK_CODEX_MODELS' : 'A2UI_BENCHMARK_LMSTUDIO_MODELS';
  const fallback = provider === 'codex-cli'
    ? process.env.A2UI_CODEX_MODEL ?? 'gpt-5.5'
    : process.env.A2UI_LMSTUDIO_MODEL ?? process.env.LM_STUDIO_MODEL ?? 'google/gemma-4-e2b';
  return (process.env[envKey]?.split(',').map((value) => value.trim()).filter(Boolean) ?? [fallback]);
}

function renderMarkdown(report: BenchmarkReport) {
  const lines = [
    '# Provider Benchmark',
    '',
    `Generated: ${report.generatedAt}`,
    `Status: ${report.passed ? 'pass' : 'fail'}`,
    '',
    '| Provider | Model | Surface | Status | Latency | Profile | Missing actions | Warnings |',
    '| --- | --- | --- | --- | ---: | --- | --- | ---: |',
    ...report.runs.map((run) =>
      [
        run.provider,
        run.model,
        run.experiment,
        run.status,
        run.latencyMs ?? 'n/a',
        run.profilePass ? 'pass' : 'fail',
        run.missingActions.join(', ') || 'none',
        run.warnings.length,
      ].join(' | '),
    ),
    '',
  ];
  return `${lines.join('\n')}\n`;
}

async function startApiServer() {
  const app = createApp();
  const server = await new Promise<ReturnType<typeof app.listen>>((resolveServer) => {
    const listeningServer = app.listen(0, '127.0.0.1', () => resolveServer(listeningServer));
  });
  const address = server.address() as AddressInfo;
  return {
    url: `http://127.0.0.1:${address.port}`,
    close: () => new Promise<void>((resolveClose, reject) => {
      server.close((error) => (error ? reject(error) : resolveClose()));
    }),
  };
}

main().catch((error) => {
  process.stderr.write(`${(error as Error).stack ?? (error as Error).message}\n`);
  process.exitCode = 1;
});
