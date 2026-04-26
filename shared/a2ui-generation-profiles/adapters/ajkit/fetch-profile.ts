import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import { fetchAjkitGenerationProfile } from '../../../../server/ajkitProfiles';
import type { GenerationProfileSurface } from '../../core/types';

const defaultFixturePaths: Record<GenerationProfileSurface, string> = {
  restaurant: 'shared/a2ui-generation-profiles/restaurant/profile.fixture.json',
  travel: 'shared/a2ui-generation-profiles/travel/profile.fixture.json',
  'candidate-review': 'shared/a2ui-generation-profiles/candidate-review/profile.fixture.json',
  'issue-triage': 'shared/a2ui-generation-profiles/issue-triage/profile.fixture.json',
  'event-ops': 'shared/a2ui-generation-profiles/event-ops/profile.fixture.json',
  'lesson-plan': 'shared/a2ui-generation-profiles/lesson-plan/profile.fixture.json',
  'home-project': 'shared/a2ui-generation-profiles/home-project/profile.fixture.json',
};

const defaultFeatureIntents: Record<GenerationProfileSurface, string> = {
  restaurant: 'Generate a restaurant booking surface with constrained A2UI output.',
  travel: 'Generate a weekend travel itinerary surface with constrained A2UI output.',
  'candidate-review': 'Generate a hiring candidate review surface with constrained A2UI output.',
  'issue-triage': 'Generate an engineering issue triage surface with constrained A2UI output.',
  'event-ops': 'Generate an event operations surface with constrained A2UI output.',
  'lesson-plan': 'Generate an adaptive lesson planning surface with constrained A2UI output.',
  'home-project': 'Generate a home project planning surface with constrained A2UI output.',
};

export async function runCli() {
  const args = process.argv.slice(2);
  const surface = readSurfaceArg(args);
  const write = args.includes('--write');
  const fixturePath = resolve(readArg(args, '--fixture') ?? defaultFixturePaths[surface]);
  const featureIntent = readArg(args, '--feature-intent') ?? defaultFeatureIntents[surface];
  const { profile } = await fetchAjkitGenerationProfile({ surface, featureIntent });
  const nextJson = stableJson(profile);

  if (write) {
    writeFileSync(fixturePath, nextJson);
    process.stdout.write(`AJKit generation profile fixture written to ${fixturePath}\n`);
    return;
  }

  const existingJson = stableJson(readFixture(fixturePath));
  if (existingJson !== nextJson) {
    throw new Error(
      `Recorded AJKit generation profile fixture is stale. Re-run with --write to update ${fixturePath}.`,
    );
  }

  process.stdout.write(`AJKit generation profile fixture matches ${fixturePath}\n`);
}

function readFixture(path: string) {
  return JSON.parse(readFileSync(path, 'utf8')) as unknown;
}

function stableJson(value: unknown) {
  return `${JSON.stringify(value, null, 2)}\n`;
}

function readArg(args: string[], name: string) {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : undefined;
}

function readSurfaceArg(args: string[]): GenerationProfileSurface {
  const value = readArg(args, '--surface');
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

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  runCli().catch((error) => {
    process.stderr.write(`${error instanceof Error ? error.stack ?? error.message : String(error)}\n`);
    process.exitCode = 1;
  });
}
