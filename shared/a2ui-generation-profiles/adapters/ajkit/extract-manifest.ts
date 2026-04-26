import { writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import candidateReviewProfileFixture from '../../candidate-review/profile.fixture.json';
import eventOpsProfileFixture from '../../event-ops/profile.fixture.json';
import homeProjectProfileFixture from '../../home-project/profile.fixture.json';
import issueTriageProfileFixture from '../../issue-triage/profile.fixture.json';
import lessonPlanProfileFixture from '../../lesson-plan/profile.fixture.json';
import restaurantProfileFixture from '../../restaurant/profile.fixture.json';
import travelProfileFixture from '../../travel/profile.fixture.json';
import type {
  A2uiGenerationProfile,
  GenerationProfileSurface,
} from '../../core/types';

type ManifestDraft = {
  schemaVersion: 'a2ui-generation-profile-package/v0.1';
  packageId: string;
  packageVersion: string;
  source: {
    type: 'agentic-judgment-kit-generation-profile';
    root: string;
    profile: string;
    adapters: {
      storybookCsf: {
        root: string;
        stories: string[];
      };
    };
  };
  renderer: {
    framework: 'react';
    a2uiVersion: '0.9';
  };
  productSurface: {
    domain: GenerationProfileSurface;
    surfaceId: string;
    intentContract: string;
    compiler: string;
  };
  entrypoints: {
    intentContract: string;
    compiler: string;
    validation: string;
  };
  allowedA2uiComponents: string[];
  validation: {
    fixtures: string;
    generationProfileValidator: string;
  };
};

type ExtractOptions = {
  packageId?: string;
  packageVersion?: string;
  root?: string;
  profileFile?: string;
  storybookRoot?: string;
  storybookStories?: string[];
};

const defaultOptions: Record<
  GenerationProfileSurface,
  Required<Pick<ExtractOptions, 'packageId' | 'packageVersion' | 'root' | 'profileFile' | 'storybookRoot' | 'storybookStories'>>
> = {
  restaurant: {
    packageId: 'local.ajkit.a2ui-generation-profile.restaurant.v0_1',
    packageVersion: '0.1.0',
    root: 'shared/a2ui-generation-profiles/restaurant',
    profileFile: 'profile.fixture.json',
    storybookRoot: 'shared/a2ui-generation-profiles/evidence/storybook',
    storybookStories: ['Button.stories.tsx', 'Card.stories.tsx', 'TextField.stories.tsx', 'Tabs.stories.tsx', 'DataTable.stories.tsx'],
  },
  travel: {
    packageId: 'local.ajkit.a2ui-generation-profile.travel.v0_1',
    packageVersion: '0.1.0',
    root: 'shared/a2ui-generation-profiles/travel',
    profileFile: 'profile.fixture.json',
    storybookRoot: 'shared/a2ui-generation-profiles/evidence/storybook',
    storybookStories: ['Button.stories.tsx', 'Card.stories.tsx', 'TextField.stories.tsx', 'Tabs.stories.tsx', 'DataTable.stories.tsx'],
  },
  'candidate-review': {
    packageId: 'local.ajkit.a2ui-generation-profile.candidate-review.v0_1',
    packageVersion: '0.1.0',
    root: 'shared/a2ui-generation-profiles/candidate-review',
    profileFile: 'profile.fixture.json',
    storybookRoot: 'shared/a2ui-generation-profiles/evidence/storybook',
    storybookStories: ['Button.stories.tsx', 'Card.stories.tsx', 'TextField.stories.tsx', 'Tabs.stories.tsx', 'DataTable.stories.tsx'],
  },
  'issue-triage': {
    packageId: 'local.ajkit.a2ui-generation-profile.issue-triage.v0_1',
    packageVersion: '0.1.0',
    root: 'shared/a2ui-generation-profiles/issue-triage',
    profileFile: 'profile.fixture.json',
    storybookRoot: 'shared/a2ui-generation-profiles/evidence/storybook',
    storybookStories: ['Button.stories.tsx', 'Card.stories.tsx', 'TextField.stories.tsx', 'Tabs.stories.tsx', 'DataTable.stories.tsx'],
  },
  'event-ops': {
    packageId: 'local.ajkit.a2ui-generation-profile.event-ops.v0_1',
    packageVersion: '0.1.0',
    root: 'shared/a2ui-generation-profiles/event-ops',
    profileFile: 'profile.fixture.json',
    storybookRoot: 'shared/a2ui-generation-profiles/evidence/storybook',
    storybookStories: ['Button.stories.tsx', 'Card.stories.tsx', 'TextField.stories.tsx', 'Tabs.stories.tsx', 'DataTable.stories.tsx'],
  },
  'lesson-plan': {
    packageId: 'local.ajkit.a2ui-generation-profile.lesson-plan.v0_1',
    packageVersion: '0.1.0',
    root: 'shared/a2ui-generation-profiles/lesson-plan',
    profileFile: 'profile.fixture.json',
    storybookRoot: 'shared/a2ui-generation-profiles/evidence/storybook',
    storybookStories: ['Button.stories.tsx', 'Card.stories.tsx', 'TextField.stories.tsx', 'Tabs.stories.tsx', 'DataTable.stories.tsx'],
  },
  'home-project': {
    packageId: 'local.ajkit.a2ui-generation-profile.home-project.v0_1',
    packageVersion: '0.1.0',
    root: 'shared/a2ui-generation-profiles/home-project',
    profileFile: 'profile.fixture.json',
    storybookRoot: 'shared/a2ui-generation-profiles/evidence/storybook',
    storybookStories: ['Button.stories.tsx', 'Card.stories.tsx', 'TextField.stories.tsx', 'Tabs.stories.tsx', 'DataTable.stories.tsx'],
  },
};

const defaultProfiles: Record<GenerationProfileSurface, A2uiGenerationProfile> = {
  restaurant: restaurantProfileFixture as A2uiGenerationProfile,
  travel: travelProfileFixture as A2uiGenerationProfile,
  'candidate-review': candidateReviewProfileFixture as A2uiGenerationProfile,
  'issue-triage': issueTriageProfileFixture as A2uiGenerationProfile,
  'event-ops': eventOpsProfileFixture as A2uiGenerationProfile,
  'lesson-plan': lessonPlanProfileFixture as A2uiGenerationProfile,
  'home-project': homeProjectProfileFixture as A2uiGenerationProfile,
};

export function extractAjkitManifestDraft(
  surface: GenerationProfileSurface = 'restaurant',
  profile: A2uiGenerationProfile = defaultProfiles[surface],
  options: ExtractOptions = {},
): ManifestDraft {
  assertProfile(surface, profile);
  const defaults = defaultOptions[surface];

  return {
    schemaVersion: 'a2ui-generation-profile-package/v0.1',
    packageId: options.packageId ?? defaults.packageId,
    packageVersion: options.packageVersion ?? defaults.packageVersion,
    source: {
      type: 'agentic-judgment-kit-generation-profile',
      root: options.root ?? defaults.root,
      profile: options.profileFile ?? defaults.profileFile,
      adapters: {
        storybookCsf: {
          root: options.storybookRoot ?? defaults.storybookRoot,
          stories: options.storybookStories ?? defaults.storybookStories,
        },
      },
    },
    renderer: {
      framework: 'react',
      a2uiVersion: '0.9',
    },
    productSurface:
      surface === 'travel'
        ? {
            domain: 'travel',
            surfaceId: 'travel-itinerary',
            intentContract: 'TravelUiIntent',
            compiler: 'compileTravelIntentToA2ui',
          }
        : surface === 'candidate-review'
          ? {
              domain: 'candidate-review',
              surfaceId: 'candidate-review',
              intentContract: 'CandidateReviewUiIntent',
              compiler: 'compileCandidateReviewIntentToA2ui',
            }
        : surface === 'issue-triage'
          ? {
              domain: 'issue-triage',
              surfaceId: 'issue-triage',
              intentContract: 'IssueTriageUiIntent',
              compiler: 'compileIssueTriageIntentToA2ui',
            }
        : surface === 'event-ops'
          ? {
              domain: 'event-ops',
              surfaceId: 'event-ops',
              intentContract: 'EventOpsUiIntent',
              compiler: 'compileEventOpsIntentToA2ui',
            }
        : surface === 'lesson-plan'
          ? {
              domain: 'lesson-plan',
              surfaceId: 'lesson-plan',
              intentContract: 'LessonPlanUiIntent',
              compiler: 'compileLessonPlanIntentToA2ui',
            }
        : surface === 'home-project'
          ? {
              domain: 'home-project',
              surfaceId: 'home-project',
              intentContract: 'HomeProjectUiIntent',
              compiler: 'compileHomeProjectIntentToA2ui',
            }
        : {
            domain: 'restaurant',
            surfaceId: 'restaurant-booking',
            intentContract: 'RestaurantUiIntent',
            compiler: 'compileRestaurantIntentToA2ui',
          },
    entrypoints:
      surface === 'travel'
        ? {
            intentContract: '../../travelIntent.ts',
            compiler: '../../travelA2uiCompiler.ts',
            validation: 'validate.ts',
          }
        : surface === 'candidate-review'
          ? {
              intentContract: '../../candidateReviewIntent.ts',
              compiler: '../../candidateReviewA2uiCompiler.ts',
              validation: 'validate.ts',
            }
        : surface === 'issue-triage'
          ? {
              intentContract: '../../issueTriageIntent.ts',
              compiler: '../../issueTriageA2uiCompiler.ts',
              validation: 'validate.ts',
            }
        : surface === 'event-ops'
          ? {
              intentContract: '../../eventOpsIntent.ts',
              compiler: '../../eventOpsA2uiCompiler.ts',
              validation: 'validate.ts',
            }
        : surface === 'lesson-plan'
          ? {
              intentContract: '../../lessonPlanIntent.ts',
              compiler: '../../lessonPlanA2uiCompiler.ts',
              validation: 'validate.ts',
            }
        : surface === 'home-project'
          ? {
              intentContract: '../../homeProjectIntent.ts',
              compiler: '../../homeProjectA2uiCompiler.ts',
              validation: 'validate.ts',
            }
        : {
            intentContract: '../../restaurantIntent.ts',
            compiler: '../../a2uiCompiler.ts',
            validation: 'validate.ts',
          },
    allowedA2uiComponents: profile.allowed_a2ui_components,
    validation: {
      fixtures: 'examples.ts',
      generationProfileValidator: 'validate.ts',
    },
  };
}

function assertProfile(surface: GenerationProfileSurface, profile: A2uiGenerationProfile) {
  if (profile.kind !== 'a2ui_generation_profile') {
    throw new Error('AJKit fixture must have kind a2ui_generation_profile.');
  }

  if (profile.surface_domain !== surface) {
    throw new Error(`Expected a ${surface} generation profile.`);
  }

  if (profile.runtime_budget.ajkit_hot_path_calls !== 0) {
    throw new Error('AJKit generation profiles must stay out of the render hot path.');
  }

  if (profile.allowed_a2ui_components.length === 0) {
    throw new Error('AJKit generation profiles must include allowed A2UI components.');
  }
}

function runCli() {
  const args = process.argv.slice(2);
  const surface = readSurfaceArg(args);
  const writePath = readArg(args, '--write');
  const manifest = extractAjkitManifestDraft(surface);
  const json = `${JSON.stringify(manifest, null, 2)}\n`;

  if (writePath) {
    writeFileSync(writePath, json);
    return;
  }

  process.stdout.write(json);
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
  runCli();
}
