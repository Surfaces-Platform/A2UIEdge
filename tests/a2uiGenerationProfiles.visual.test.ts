import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { chromium, type Browser } from 'playwright-chromium';
import { createServer, type ViteDevServer } from 'vite';
import react from '@vitejs/plugin-react';
import type { AddressInfo } from 'node:net';
import { createApp } from '../server/index';
import type { A2uiGenerationProfile } from '../shared/a2ui-generation-profiles/core/types';
import { exampleRestaurantProfileIntent } from '../shared/a2ui-generation-profiles/restaurant/examples';
import { exampleCandidateReviewProfileIntent } from '../shared/a2ui-generation-profiles/candidate-review/examples';
import { exampleEventOpsProfileIntent } from '../shared/a2ui-generation-profiles/event-ops/examples';
import { exampleHomeProjectProfileIntent } from '../shared/a2ui-generation-profiles/home-project/examples';
import { exampleIssueTriageProfileIntent } from '../shared/a2ui-generation-profiles/issue-triage/examples';
import { exampleLessonPlanProfileIntent } from '../shared/a2ui-generation-profiles/lesson-plan/examples';
import { exampleTravelProfileIntent } from '../shared/a2ui-generation-profiles/travel/examples';
import type { EventOpsUiIntent } from '../shared/eventOpsIntent';
import type { HomeProjectUiIntent } from '../shared/homeProjectIntent';
import type { IssueTriageUiIntent } from '../shared/issueTriageIntent';
import type { LessonPlanUiIntent } from '../shared/lessonPlanIntent';
import type { RestaurantUiIntent } from '../shared/restaurantIntent';
import type { TravelUiIntent } from '../shared/travelIntent';
import type { A2uiExperienceDirective, A2uiVisualDirective } from '../shared/a2uiVisualRules';

let browser: Browser;
let webServer: ViteDevServer;
let apiServer: Awaited<ReturnType<typeof startApiServer>>;
let baseUrl: string;

function createTestApp() {
  return createApp({
    assertLlmProviderReady: async () => {},
    generateRestaurantIntent: async (prompt) => {
      const intent = JSON.parse(JSON.stringify(exampleRestaurantProfileIntent)) as RestaurantUiIntent;

      if (prompt.includes('Continue Restaurant after client action') && prompt.includes('confirm-reservation')) {
        return {
          ...intent,
          title: 'Dinner near Hayes Valley confirmation ready',
          summary:
            'The selected booking details are ready to review; no external reservation system has been changed.',
        };
      }

      return intent;
    },
    generateTravelIntent: async () => JSON.parse(JSON.stringify(exampleTravelProfileIntent)) as TravelUiIntent,
    generateCandidateReviewIntent: async () => exampleCandidateReviewProfileIntent,
    generateIssueTriageIntent: async (prompt) => {
      const intent = JSON.parse(JSON.stringify(exampleIssueTriageProfileIntent)) as IssueTriageUiIntent;

      if (prompt.includes('Continue Issue Triage after client action') && prompt.includes('assign-owner')) {
        return {
          ...intent,
          title: 'Payments reliability issue triage - owner assignment prepared',
          summary:
            'The selected issue now has an owner assignment path prepared; no external tracking system has been changed.',
          triage: {
            ...intent.triage,
            triageGoal:
              'Prepare the highest-risk release blockers for owner assignment while keeping follow-up evidence explicit.',
          },
        };
      }

      return intent;
    },
    generateEventOpsIntent: async (prompt) => {
      const intent = JSON.parse(JSON.stringify(exampleEventOpsProfileIntent)) as EventOpsUiIntent;

      if (prompt.includes('Continue Event Ops after client action') && prompt.includes('assign-shift')) {
        return {
          ...intent,
          title: 'Community health fair operations plan - shift coverage prepared',
          summary:
            'The selected runbook area now has a shift coverage path prepared; no external staffing system has been changed.',
          event: {
            ...intent.event,
            operatingGoal:
              'Prepare volunteer coverage decisions while keeping real assignments and messages outside this UI.',
          },
        };
      }

      return intent;
    },
    generateLessonPlanIntent: async (prompt) => {
      const intent = JSON.parse(JSON.stringify(exampleLessonPlanProfileIntent)) as LessonPlanUiIntent;

      if (prompt.includes('Continue Lesson Plan after client action') && prompt.includes('adapt-difficulty')) {
        return {
          ...intent,
          title: 'Ecosystem interactions lesson plan - difficulty adapted',
          summary:
            'The lesson now highlights a differentiated path; no LMS, grading, or student record has been changed.',
          classContext: {
            ...intent.classContext,
            learnerNeeds:
              'Mixed reading levels with a clearer choice path for oral, diagram, and short written responses',
          },
        };
      }

      return intent;
    },
    generateHomeProjectIntent: async (prompt) => {
      const intent = JSON.parse(JSON.stringify(exampleHomeProjectProfileIntent)) as HomeProjectUiIntent;

      if (prompt.includes('Continue Home Project after client action') && prompt.includes('revise-scope')) {
        return {
          ...intent,
          title: 'Weekend mudroom refresh plan - scope revised',
          summary:
            'The weekend scope is narrowed to measuring, wall protection, and hook layout; no purchase or calendar change has been made.',
          project: {
            ...intent.project,
            objective: 'Prioritize reversible storage improvements and defer anything that needs contractor review.',
          },
        };
      }

      return intent;
    },
    loadGenerationProfile: async ({ surface, source = 'fixture', featureIntent }) => {
      const module =
        surface === 'travel'
          ? await import('../shared/a2ui-generation-profiles/travel/profile.fixture.json')
          : surface === 'candidate-review'
            ? await import('../shared/a2ui-generation-profiles/candidate-review/profile.fixture.json')
            : surface === 'issue-triage'
              ? await import('../shared/a2ui-generation-profiles/issue-triage/profile.fixture.json')
            : surface === 'event-ops'
              ? await import('../shared/a2ui-generation-profiles/event-ops/profile.fixture.json')
            : surface === 'lesson-plan'
              ? await import('../shared/a2ui-generation-profiles/lesson-plan/profile.fixture.json')
            : surface === 'home-project'
              ? await import('../shared/a2ui-generation-profiles/home-project/profile.fixture.json')
          : await import('../shared/a2ui-generation-profiles/restaurant/profile.fixture.json');
      const profile = JSON.parse(JSON.stringify(module.default)) as A2uiGenerationProfile;

      if (typeof featureIntent === 'string' && featureIntent.trim().length > 0) {
        profile.feature_intent = featureIntent;
      }

      return {
        surface,
        source,
        profile,
        metadata: {
          fetchedAt: '2026-04-23T00:00:00.000Z',
          profileId: String(profile.profile_id),
          featureIntent: profile.feature_intent,
          transport: source === 'live' ? 'loopback-http' : 'fixture',
          endpoint: source === 'live' ? 'http://127.0.0.1:8765/mcp' : undefined,
          ajkitPath: source === 'live' ? '/Users/mike/AgenticJudgmentKit' : undefined,
        },
      };
    },
    resolveExperienceDirective: async ({ surface, profileId, visualSignals, allowedComponents, allowedActions }) => {
      const urgent = visualSignals.some((signal) => signal.type === 'urgency');
      const directive = createVisualDirective(profileId, urgent ? 'state.urgent.v1' : 'neutral.default.v1');
      const experienceDirective = createExperienceDirective({
        profileId,
        surface,
        visualDirective: directive,
        allowedComponents: allowedComponents ?? ['Column', 'Row', 'Card', 'Text', 'TextField', 'Button', 'Tabs'],
        allowedActions: allowedActions ?? [],
      });

      return {
        surface,
        source: 'live',
        directive: experienceDirective,
        metadata: {
          fetchedAt: '2026-04-23T00:00:00.000Z',
          directiveId: experienceDirective.directive_id,
          visualProfileId: experienceDirective.visual.visual_profile_id,
          transport: 'loopback-http',
          endpoint: 'http://127.0.0.1:8765/mcp',
          ajkitPath: '/Users/mike/AgenticJudgmentKit',
        },
      };
    },
    listCodexModels: async () => [
      {
        id: 'gpt-5.5',
        name: 'gpt-5.5',
        provider: 'codex-cli',
        source: 'fallback',
        defaultReasoningEffort: 'medium',
        reasoningOptions: [
          { id: 'low', label: 'Low' },
          { id: 'medium', label: 'Medium', default: true },
          { id: 'high', label: 'High' },
          { id: 'xhigh', label: 'Extra high' },
        ],
      },
    ],
    listLmStudioModelEntries: async () => [
      {
        id: 'test-model',
        name: 'test-model',
        provider: 'lmstudio',
        source: 'fallback',
        defaultReasoningEffort: 'provider-default',
        reasoningOptions: [{ id: 'provider-default', label: 'Model default', default: true }],
      },
    ],
    defaultLlmProvider: 'lmstudio',
    codexModel: 'gpt-5.5',
    lmStudioModel: 'test-model',
    codexReasoningEffort: 'medium',
    lmStudioReasoningEffort: 'provider-default',
  });
}

function createExperienceDirective({
  profileId,
  surface,
  visualDirective,
  allowedComponents,
  allowedActions,
}: {
  profileId: string;
  surface: string;
  visualDirective: A2uiVisualDirective;
  allowedComponents: string[];
  allowedActions: string[];
}): A2uiExperienceDirective {
  return {
    version: '1.0.0',
    kind: 'a2ui_experience_directive',
    directive_id: `${profileId}.experience.${visualDirective.visual_profile_id}`,
    visual: {
      visual_profile_id: visualDirective.visual_profile_id,
      tokens: visualDirective.tokens,
      component_recipes: visualDirective.component_recipes,
      semantic_hints: {
        imagery: ['contextual evidence'],
        iconography: ['list-check'],
      },
    },
    layout: {
      density: surface === 'issue-triage' || surface === 'event-ops' ? 'compact' : 'comfortable',
      grouping: 'context-aware proof grouping',
      priority_sections: ['context', 'criteria', 'items'],
      repeated_entity_presentation: surface === 'restaurant' ? 'cards' : 'tabs',
    },
    content: {
      tone: 'focused, practical, context-aware',
      framing: 'Frame the surface around user intent and safe next actions.',
      section_labels: {
        context: 'Context',
        criteria: 'Decision criteria',
        items: surface === 'travel' ? 'Daily itinerary' : 'Options',
      },
      empty_state: 'Generate an adaptive A2UI surface.',
      loading_state: 'Resolving context-aware surface direction.',
      error_state: 'The surface could not be adapted.',
    },
    interaction: {
      primary_action_emphasis: 'first-approved-action',
      secondary_action_treatment: 'outline-neutral',
      continuation_focus: 'Refresh the surface around the user action.',
      no_side_effects_reminder: 'Generated actions describe UI state only.',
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
      model_provider: 'test',
      model: 'test-directive-model',
      authority_packet: {
        version: '1.0.0',
        kind: 'a2ui_authority_packet',
        source: 'ajkit-mcp',
        profileId,
        surface,
        resolverTool: 'resolve_a2ui_experience_directive',
        transport: 'loopback-http',
        approvedComponents: allowedComponents,
        approvedActions: allowedActions,
        validation: {
          status: 'pass',
          checks: ['safe-directive-syntax', 'contrast', 'approved-components', 'approved-actions'],
        },
        directive: {
          provider: 'test',
          model: 'test-directive-model',
          fallback: false,
          attempts: 1,
        },
      },
    },
    rationale: [`Resolved ${visualDirective.visual_profile_id}.`],
  };
}

function createVisualDirective(
  profileId: string,
  visualProfileId: A2uiVisualDirective['visual_profile_id'],
): A2uiVisualDirective {
  const urgent = visualProfileId === 'state.urgent.v1';

  return {
    version: '1.0.0',
    kind: 'a2ui_visual_directive',
    directive_id: `${profileId}.${visualProfileId}`,
    visual_profile_id: visualProfileId,
    tokens: urgent
      ? {
          accentPrimary: '#B91C1C',
          accentSecondary: '#A16207',
          surface: '#FFFBFA',
          surfaceMuted: '#FEE2E2',
          text: '#18181B',
          border: '#FCA5A5',
          focusRing: '#DC2626',
        }
      : {
          accentPrimary: '#111111',
          accentSecondary: '#71717A',
          surface: '#FFFFFF',
          surfaceMuted: '#F4F4F5',
          text: '#18181B',
          border: '#D4D4D8',
          focusRing: '#18181B',
        },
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
    rationale: [urgent ? 'Urgency signal selected urgent profile.' : 'Default neutral profile.'],
  };
}

async function startApiServer() {
  const app = createTestApp();

  return new Promise<{ close: () => Promise<void>; url: string }>((resolve, reject) => {
    const server = app.listen(0, '127.0.0.1', () => {
      const address = server.address();
      if (!address || typeof address === 'string') {
        reject(new Error('API server did not expose a TCP address.'));
        return;
      }

      resolve({
        url: `http://127.0.0.1:${(address as AddressInfo).port}`,
        close: () =>
          new Promise<void>((closeResolve, closeReject) => {
            server.close((error) => (error ? closeReject(error) : closeResolve()));
          }),
      });
    });
  });
}

describe('A2UI generation profile inspector route', () => {
  beforeAll(async () => {
    apiServer = await startApiServer();
    webServer = await createServer({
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

    baseUrl = `http://127.0.0.1:${address.port}`;
    browser = await chromium.launch({ headless: true });
  }, 30000);

  afterAll(async () => {
    await browser?.close();
    await webServer?.close();
    await apiServer?.close();
  });

  it('renders the restaurant inspector from the primary profile route and records an action event', async () => {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const browserErrors: string[] = [];
    let generateRequests = 0;

    page.on('console', (message) => {
      if (message.type() === 'error') {
        browserErrors.push(message.text());
      }
    });
    page.on('pageerror', (error) => browserErrors.push(error.message));
    page.on('request', (request) => {
      if (new URL(request.url()).pathname === '/api/generate-ui') {
        generateRequests += 1;
      }
    });

    await page.goto(`${baseUrl}/?a2uiInspector=profile`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('text=A2UI Generation Profile Inspector');
    await page.waitForSelector('text=Dinner near Hayes Valley');
    await page.getByRole('button', { name: 'Confirm reservation' }).click();
    await page.waitForFunction(() => document.body.innerText.includes('confirm-reservation'));

    const inspectorState = await page.evaluate(() => {
      const rail = document.querySelector<HTMLElement>('.right-rail');
      return {
        actionLogged: document.body.innerText.includes('confirm-reservation'),
        validationPassed: document.body.innerText.includes('profile pass'),
        hasModeSwitch: Boolean(document.querySelector('.mode-switch')),
        railWidth: Math.round(rail?.getBoundingClientRect().width ?? 0),
        railHeight: Math.round(rail?.getBoundingClientRect().height ?? 0),
      };
    });

    expect(inspectorState.actionLogged).toBe(true);
    expect(inspectorState.validationPassed).toBe(true);
    expect(inspectorState.hasModeSwitch).toBe(false);
    expect(inspectorState.railWidth).toBe(360);
    expect(inspectorState.railHeight).toBe(900);
    expect(generateRequests).toBe(0);
    expect(browserErrors).toEqual([]);

    await page.close();
  }, 30000);

  it('shows every product mode in the normal product dropdown', async () => {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });

    await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('#experiment-select');

    const modeState = await page.evaluate(() => {
      const select = document.querySelector<HTMLSelectElement>('#experiment-select');

      return {
        selectedValue: select?.value,
        ajkitChecked: (document.querySelector('.toolbar-toggle input') as HTMLInputElement | null)?.checked,
        prompt: (document.querySelector('#prompt') as HTMLTextAreaElement | null)?.value,
        options: Array.from(select?.options ?? []).map((option) => ({
          value: option.value,
          label: option.textContent?.trim(),
        })),
        hasSegmentedToolbar: Boolean(document.querySelector('.toolbar-mode-switch')),
      };
    });

    expect(modeState.selectedValue).toBe('restaurant');
    expect(modeState.ajkitChecked).toBe(true);
    expect(modeState.prompt).toContain('Hayes Valley');
    expect(modeState.options).toEqual([
      { value: 'restaurant', label: 'Restaurant' },
      { value: 'travel', label: 'Travel' },
      { value: 'candidate-review', label: 'Candidate Review' },
      { value: 'issue-triage', label: 'Issue Triage' },
      { value: 'event-ops', label: 'Event Ops' },
      { value: 'lesson-plan', label: 'Lesson Plan' },
      { value: 'home-project', label: 'Home Project' },
    ]);
    expect(modeState.hasSegmentedToolbar).toBe(false);

    await page.getByLabel('Experiment mode').selectOption('home-project');
    expect(await page.locator('#prompt').inputValue()).toContain('mudroom');

    await page.close();
  }, 30000);

  it('loads the Restaurant dataset on mode selection and renders API restaurant candidates', async () => {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const datasetRequests: string[] = [];

    page.on('request', (request) => {
      const url = new URL(request.url());
      if (url.pathname === '/api/datasets/restaurant') {
        datasetRequests.push(url.search);
      }
    });

    await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => document.body.innerText.includes('Dataset') && document.body.innerText.includes('ready (4)'));

    await page.getByLabel('Experiment mode').selectOption('travel');
    await page.waitForSelector('text=Generate a weekend city itinerary UI from the local Gemma model.');
    await page.getByLabel('Experiment mode').selectOption('restaurant');
    await page.waitForFunction(() =>
      document.body.innerText.includes('Dataset') &&
      document.body.innerText.includes('ready (4)') &&
      document.body.innerText.includes('/restaurants?city=SF'),
    );

    await page.getByRole('button', { name: 'Generate' }).click();
    await page.waitForSelector('text=Luna Rossa Hayes');
    await page.waitForFunction(() => document.body.innerText.includes('profile pass'));

    const datasetState = await page.evaluate(() => ({
      selectedMode: (document.querySelector('#experiment-select') as HTMLSelectElement | null)?.value,
      diagnosticsReady: document.body.innerText.includes('Dataset') && document.body.innerText.includes('ready'),
      diagnosticsCity: document.body.innerText.includes('Dataset city') && document.body.innerText.includes('SF'),
      diagnosticsEndpoint:
        document.body.innerText.includes('Dataset endpoint') &&
        document.body.innerText.includes('/restaurants?city=SF'),
      diagnosticsRecords:
        document.body.innerText.includes('Dataset records') && document.body.innerText.includes('500'),
      diagnosticsLatency: document.body.innerText.includes('Dataset latency'),
      apiNamesVisible: document.body.innerText.includes('Luna Rossa Hayes'),
      nonMatchingNeighborhoodsHidden:
        !document.body.innerText.includes('North Beach Osteria') &&
        !document.body.innerText.includes('Mission Pasta Room'),
      modelCandidateHidden: !document.body.innerText.includes('Bella Sera'),
      profilePass: document.body.innerText.includes('profile pass'),
    }));

    expect(datasetRequests.length).toBeGreaterThanOrEqual(2);
    expect(datasetRequests).toContain('?city=SF');
    expect(datasetState).toEqual({
      selectedMode: 'restaurant',
      diagnosticsReady: true,
      diagnosticsCity: true,
      diagnosticsEndpoint: true,
      diagnosticsRecords: true,
      diagnosticsLatency: true,
      apiNamesVisible: true,
      nonMatchingNeighborhoodsHidden: true,
      modelCandidateHidden: true,
      profilePass: true,
    });

    await page.close();
  }, 30000);

  it('opens provider drawer with provider-specific model controls without moving the surface', async () => {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });

    await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.surface-frame');
    const surfaceBoxBefore = await page.locator('.surface-frame').boundingBox();

    await page.getByRole('button', { name: 'Provider' }).click();
    expect(await page.getByRole('dialog', { name: 'Provider settings' }).isVisible()).toBe(true);
    const drawerLayerStyles = await page.locator('.drawer-layer').evaluate((element) => {
      const styles = window.getComputedStyle(element);

      return {
        backdropFilter: styles.backdropFilter || styles.getPropertyValue('-webkit-backdrop-filter'),
        backgroundColor: styles.backgroundColor,
      };
    });
    expect(drawerLayerStyles.backdropFilter).toContain('blur(6px)');
    expect(drawerLayerStyles.backgroundColor).toBe('rgba(9, 15, 24, 0.14)');
    expect(await page.locator('#provider-select').inputValue()).toBe('codex-cli');
    expect(await page.locator('#codex-model-select').isVisible()).toBe(true);
    expect(await page.locator('#codex-reasoning-select').isVisible()).toBe(true);
    expect(await page.locator('#lmstudio-model-select').isVisible()).toBe(false);
    expect(await page.locator('#lmstudio-reasoning-select').isVisible()).toBe(false);

    await page.locator('#provider-select').selectOption('lmstudio');
    expect(await page.locator('#lmstudio-model-select').isVisible()).toBe(true);
    expect(await page.locator('#lmstudio-reasoning-select').isVisible()).toBe(true);
    expect(await page.locator('#codex-model-select').isVisible()).toBe(false);
    expect(await page.locator('#codex-reasoning-select').isVisible()).toBe(false);

    const surfaceBoxAfter = await page.locator('.surface-frame').boundingBox();
    expect(surfaceBoxAfter?.x).toBe(surfaceBoxBefore?.x);
    expect(surfaceBoxAfter?.width).toBe(surfaceBoxBefore?.width);

    await page.close();
  }, 30000);

  it('keeps generated action buttons in the host bottom action slot while scrolling', async () => {
    const page = await browser.newPage({ viewport: { width: 1135, height: 957 } });

    await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'Generate' }).click();
    await page.getByRole('button', { name: 'Confirm reservation' }).waitFor({ state: 'visible' });

    const stickyState = await page.evaluate(async () => {
      const frame = document.querySelector<HTMLElement>('.a2ui-mobile-frame');
      const scrollport = document.querySelector<HTMLElement>('.a2ui-mobile-scrollport');
      const actionRow = document.querySelector<HTMLElement>('.a2ui-host-action-slot');
      const confirmButton = Array.from(document.querySelectorAll<HTMLButtonElement>('.a2ui-host-action-slot button')).find(
        (button) => button.textContent?.includes('Confirm reservation'),
      );
      const refineButton = Array.from(document.querySelectorAll<HTMLButtonElement>('.a2ui-host-action-slot button')).find(
        (button) => button.textContent?.includes('Refine search'),
      );
      const inlineConfirmCount = Array.from(document.querySelectorAll<HTMLButtonElement>('.a2ui-mobile-frame button')).filter(
        (button) => button.textContent?.includes('Confirm reservation'),
      ).length;

      if (!frame || !scrollport || !actionRow || !confirmButton || !refineButton) {
        return null;
      }

      const readState = () => {
        const frameRect = frame.getBoundingClientRect();
        const scrollportRect = scrollport.getBoundingClientRect();
        const rowRect = actionRow.getBoundingClientRect();
        const confirmRect = confirmButton.getBoundingClientRect();
        const refineRect = refineButton.getBoundingClientRect();
        const styles = window.getComputedStyle(actionRow);
        const frameStyles = window.getComputedStyle(frame);
        const scrollportStyles = window.getComputedStyle(scrollport);

        return {
          frameBottom: Math.round(frameRect.bottom),
          frameLeft: Math.round(frameRect.left),
          frameRight: Math.round(frameRect.right),
          frameOverflow: frameStyles.overflow,
          frameRadius: frameStyles.borderTopLeftRadius,
          scrollportLeft: Math.round(scrollportRect.left),
          scrollportRight: Math.round(scrollportRect.right),
          scrollportOverflowY: scrollportStyles.overflowY,
          rowBottom: Math.round(rowRect.bottom),
          rowTop: Math.round(rowRect.top),
          confirmBottom: Math.round(confirmRect.bottom),
          refineBottom: Math.round(refineRect.bottom),
          position: styles.position,
          zIndex: styles.zIndex,
          frameScrollTop: Math.round(frame.scrollTop),
          scrollTop: Math.round(scrollport.scrollTop),
          scrollHeight: scrollport.scrollHeight,
          clientHeight: scrollport.clientHeight,
          inlineConfirmCount,
        };
      };

      const beforeScroll = readState();
      scrollport.scrollTop = Math.min(260, scrollport.scrollHeight - scrollport.clientHeight);
      await new Promise((resolve) => window.requestAnimationFrame(resolve));
      const afterScroll = readState();

      return { beforeScroll, afterScroll };
    });

    expect(stickyState).not.toBeNull();
    expect(stickyState?.beforeScroll.position).toBe('absolute');
    expect(stickyState?.afterScroll.position).toBe('absolute');
    expect(stickyState?.beforeScroll.inlineConfirmCount).toBe(0);
    expect(stickyState?.afterScroll.inlineConfirmCount).toBe(0);
    expect(stickyState?.beforeScroll.frameOverflow).toBe('hidden');
    expect(stickyState?.beforeScroll.frameRadius).toBe('22px');
    expect(stickyState?.beforeScroll.scrollportOverflowY).toBe('auto');
    expect(stickyState?.afterScroll.frameScrollTop).toBe(0);
    expect(stickyState?.afterScroll.scrollTop).toBeGreaterThan(0);
    expect(stickyState?.beforeScroll.scrollportLeft).toBeGreaterThanOrEqual(stickyState?.beforeScroll.frameLeft ?? 0);
    expect(stickyState?.beforeScroll.scrollportRight).toBeLessThanOrEqual(stickyState?.beforeScroll.frameRight ?? 0);
    expect(Math.abs((stickyState?.beforeScroll.frameBottom ?? 0) - (stickyState?.beforeScroll.rowBottom ?? 0))).toBeLessThanOrEqual(2);
    expect(Math.abs((stickyState?.afterScroll.frameBottom ?? 0) - (stickyState?.afterScroll.rowBottom ?? 0))).toBeLessThanOrEqual(2);
    expect(stickyState?.afterScroll.confirmBottom).toBeLessThanOrEqual(stickyState?.afterScroll.frameBottom ?? 0);
    expect(stickyState?.afterScroll.refineBottom).toBeLessThanOrEqual(stickyState?.afterScroll.frameBottom ?? 0);

    await page.close();
  }, 30000);

  it('keeps the product mode selector compact as a dropdown', async () => {
    const page = await browser.newPage({ viewport: { width: 1120, height: 900 } });

    await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.mode-select');

    const selectState = await page.evaluate(() => {
      const promptModeRow = document.querySelector<HTMLElement>('.prompt-mode-row');
      const prompt = document.querySelector<HTMLTextAreaElement>('#prompt');
      const selectControl = document.querySelector<HTMLElement>('.mode-select-control');
      const select = document.querySelector<HTMLSelectElement>('.mode-select');
      const modeLabel = document.querySelector<HTMLElement>('.mode-select-label');
      const toolbar = document.querySelector<HTMLElement>('.toolbar');
      const generateButton = document.querySelector<HTMLElement>('.toolbar-actions > button');
      const promptModeRowRect = promptModeRow?.getBoundingClientRect();
      const promptRect = prompt?.getBoundingClientRect();
      const selectControlRect = selectControl?.getBoundingClientRect();
      const selectRect = select?.getBoundingClientRect();
      const modeLabelRect = modeLabel?.getBoundingClientRect();
      const buttonRect = generateButton?.getBoundingClientRect();
      const styles = select ? window.getComputedStyle(select) : null;

      return {
        modeSelectInsidePromptRow:
          promptModeRowRect && selectControlRect
            ? selectControlRect.left >= promptModeRowRect.left &&
              selectControlRect.right <= promptModeRowRect.right + 1 &&
              selectControlRect.top >= promptModeRowRect.top &&
              selectControlRect.bottom <= promptModeRowRect.bottom + 1
            : false,
        modeSelectOutsideToolbar:
          toolbar && selectControl ? !toolbar.contains(selectControl) : false,
        promptAndSelectTopAligned:
          promptRect && selectRect ? Math.abs(promptRect.top - selectRect.top) <= 1 : false,
        modeLabelAboveSelect:
          modeLabelRect && selectRect ? modeLabelRect.bottom <= selectRect.top : false,
        generateButtonVisible: Boolean(buttonRect && buttonRect.width > 0 && buttonRect.height > 0),
        selectVisible: Boolean(selectRect && selectRect.width > 0 && selectRect.height > 0),
        selectBackground: styles?.backgroundColor ?? null,
        selectBorderRadius: styles?.borderRadius ?? null,
        selectHeight: Math.round(selectRect?.height ?? 0),
        selectWidth: Math.round(selectRect?.width ?? 0),
        optionCount: select?.options.length ?? 0,
        selectedValue: select?.value ?? null,
        hasSegmentedToolbar: Boolean(document.querySelector('.toolbar-mode-switch')),
        toolbarOverflow: toolbar ? toolbar.scrollWidth > toolbar.clientWidth : true,
      };
    });

    expect(selectState.modeSelectInsidePromptRow).toBe(true);
    expect(selectState.modeSelectOutsideToolbar).toBe(true);
    expect(selectState.promptAndSelectTopAligned).toBe(true);
    expect(selectState.modeLabelAboveSelect).toBe(true);
    expect(selectState.generateButtonVisible).toBe(true);
    expect(selectState.selectVisible).toBe(true);
    expect(selectState.toolbarOverflow).toBe(false);
    expect(selectState.hasSegmentedToolbar).toBe(false);
    expect(selectState.optionCount).toBe(7);
    expect(selectState.selectedValue).toBe('restaurant');
    expect(selectState.selectBackground).toBe('rgb(255, 255, 255)');
    expect(selectState.selectBorderRadius).toBe('8px');
    expect(selectState.selectHeight).toBeGreaterThanOrEqual(36);
    expect(selectState.selectWidth).toBeLessThanOrEqual(220);

    await page.close();
  }, 30000);

  it('matches the experiment chrome to the dark color scheme', async () => {
    const page = await browser.newPage({ viewport: { width: 1120, height: 900 } });

    await page.emulateMedia({ colorScheme: 'dark' });
    await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('.mode-select');
    await page.getByLabel('AJKit MCP').uncheck();
    await page.waitForFunction(() => !document.querySelector('.a2ui-mobile-frame')?.classList.contains('visual-directed'));

    const darkChromeState = await page.evaluate(() => {
      const readColor = (selector: string, property: keyof CSSStyleDeclaration) => {
        const element = document.querySelector<HTMLElement>(selector);

        return element ? window.getComputedStyle(element)[property] : null;
      };

      return {
        bodyBackground: window.getComputedStyle(document.body).backgroundColor,
        shellBackground: readColor('.app-shell', 'backgroundColor'),
        surfaceBackground: readColor('.surface-frame', 'backgroundColor'),
        actionLogBackground: readColor('.action-log', 'backgroundColor'),
        diagnosticsBackground: readColor('.diagnostics', 'backgroundColor'),
        selectBackground: readColor('.mode-select', 'backgroundColor'),
        selectColor: readColor('.mode-select', 'color'),
        promptBackground: readColor('#prompt', 'backgroundColor'),
        promptColor: readColor('#prompt', 'color'),
      };
    });

    expect(darkChromeState.bodyBackground).toBe('rgb(15, 15, 18)');
    expect(darkChromeState.shellBackground).toBe('rgb(15, 15, 18)');
    expect(darkChromeState.surfaceBackground).toBe('rgb(24, 24, 27)');
    expect(darkChromeState.actionLogBackground).toBe('rgb(24, 24, 27)');
    expect(darkChromeState.diagnosticsBackground).toBe('rgb(24, 24, 27)');
    expect(darkChromeState.selectBackground).toBe('rgb(24, 24, 27)');
    expect(darkChromeState.selectColor).toBe('rgb(244, 244, 245)');
    expect(darkChromeState.promptBackground).toBe('rgb(24, 24, 27)');
    expect(darkChromeState.promptColor).toBe('rgb(244, 244, 245)');

    await page.close();
  }, 30000);

  it('applies AJKit style preview tokens to the idle A2UI surface before generation without extra surface spacing', async () => {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const generateRequests: string[] = [];
    page.on('request', (request) => {
      if (new URL(request.url()).pathname === '/api/generate-ui') {
        generateRequests.push(request.postData() ?? '');
      }
    });

    await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => document.querySelector('.a2ui-mobile-frame')?.classList.contains('visual-directed'));
    await page.waitForSelector('text=AJKit tokens applied');

    const previewState = await page.evaluate(() => {
      const shell = document.querySelector<HTMLElement>('.app-shell');
      const host = document.querySelector<HTMLElement>('.surface-frame');
      const device = document.querySelector<HTMLElement>('.a2ui-mobile-device');
      const frame = document.querySelector<HTMLElement>('.a2ui-mobile-frame');
      const scrollport = document.querySelector<HTMLElement>('.a2ui-mobile-scrollport');
      const actionLog = document.querySelector<HTMLElement>('.action-log');
      const emptyState = document.querySelector<HTMLElement>('.a2ui-mobile-frame.visual-directed .empty-state');
      const hostStyles = host ? window.getComputedStyle(host) : null;
      const actionLogStyles = actionLog ? window.getComputedStyle(actionLog) : null;
      const styles = frame ? window.getComputedStyle(frame) : null;
      const scrollportStyles = scrollport ? window.getComputedStyle(scrollport) : null;
      const emptyStyles = emptyState ? window.getComputedStyle(emptyState) : null;
      const hostRect = host?.getBoundingClientRect();
      const deviceRect = device?.getBoundingClientRect();

      return {
        appVisualDirected: shell?.classList.contains('visual-directed'),
        hostVisualDirected: host?.classList.contains('visual-directed'),
        visualDirected: frame?.classList.contains('visual-directed'),
        stylePreviewed: frame?.classList.contains('style-previewed'),
        hostMode: host?.getAttribute('data-a2ui-host-mode'),
        previewStatus: frame?.getAttribute('data-a2ui-style-preview-status'),
        visualProfile: frame?.getAttribute('data-a2ui-visual-profile'),
        token: styles?.getPropertyValue('--a2ui-token-accent-primary').trim(),
        hostToken: hostStyles?.getPropertyValue('--a2ui-token-accent-primary').trim(),
        hostBackground: hostStyles?.backgroundColor,
        hostBackgroundImage: hostStyles?.backgroundImage ?? '',
        actionLogBackground: actionLogStyles?.backgroundColor,
        deviceWidth: deviceRect?.width ?? 0,
        hostWidth: hostRect?.width ?? 0,
        frameOverflow: styles?.overflow,
        scrollportPadding: scrollportStyles?.paddingTop,
        scrollportOverflowY: scrollportStyles?.overflowY,
        emptyStateBorder: emptyStyles?.borderTopWidth,
        emptyStateRadius: emptyStyles?.borderTopLeftRadius,
        emptyStateOutline: emptyStyles?.outlineWidth,
        emptyStateStyled: Boolean(document.querySelector('.a2ui-mobile-frame.visual-directed .empty-state')),
        schemaWaiting: document.body.innerText.includes('Schema') && document.body.innerText.includes('waiting'),
        renderWaiting: document.body.innerText.includes('Render') && document.body.innerText.includes('waiting'),
        previewDiagnostic: document.body.innerText.includes('Style preview') && document.body.innerText.includes('applied via loopback-http'),
        noGeneratedIntent: document.body.innerText.includes('Intent JSON') && document.body.innerText.includes('null'),
        noActionEvents: document.body.innerText.includes('0 events'),
      };
    });

    expect(previewState.appVisualDirected).toBe(false);
    expect(previewState.hostVisualDirected).toBe(false);
    expect(previewState.visualDirected).toBe(true);
    expect(previewState.stylePreviewed).toBe(true);
    expect(previewState.hostMode).toBe('restaurant');
    expect(previewState.previewStatus).toBe('applied');
    expect(previewState.visualProfile).toBe('neutral.default.v1');
    expect(previewState.token).toBe('#111111');
    expect(previewState.hostToken).toBe('');
    expect(previewState.hostBackground).toBe('rgb(248, 242, 234)');
    expect(previewState.hostBackgroundImage).toContain('repeating-linear-gradient');
    expect(previewState.actionLogBackground).toBe('rgb(255, 255, 255)');
    expect(previewState.deviceWidth).toBeLessThan(previewState.hostWidth);
    expect(previewState.frameOverflow).toBe('hidden');
    expect(previewState.scrollportPadding).toBe('14px');
    expect(previewState.scrollportOverflowY).toBe('auto');
    expect(previewState.emptyStateBorder).toBe('0px');
    expect(previewState.emptyStateRadius).toBe('0px');
    expect(previewState.emptyStateOutline).toBe('0px');
    expect(previewState.emptyStateStyled).toBe(true);
    expect(previewState.schemaWaiting).toBe(true);
    expect(previewState.renderWaiting).toBe(true);
    expect(previewState.previewDiagnostic).toBe(true);
    expect(previewState.noGeneratedIntent).toBe(true);
    expect(previewState.noActionEvents).toBe(true);
    expect(generateRequests).toHaveLength(0);

    await page.close();
  }, 30000);

  it('clears AJKit style preview styling when AJKit MCP is disabled', async () => {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });

    await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => document.querySelector('.a2ui-mobile-frame')?.classList.contains('visual-directed'));
    await page.getByLabel('AJKit MCP').uncheck();
    await page.waitForFunction(() => !document.querySelector('.a2ui-mobile-frame')?.classList.contains('visual-directed'));

    const baselineState = await page.evaluate(() => {
      const frame = document.querySelector<HTMLElement>('.a2ui-mobile-frame');

      return {
        visualDirected: frame?.classList.contains('visual-directed'),
        previewStatus: frame?.getAttribute('data-a2ui-style-preview-status'),
        previewDiagnostic:
          document.body.innerText.includes('Style preview') &&
          document.body.innerText.includes('baseline disabled'),
        composerBaselineNotice: Array.from(document.querySelectorAll('.composer .notice-text')).some((element) =>
          element.textContent?.includes('Baseline mode'),
        ),
        diagnosticsBaselineNotice: document.querySelector('.diagnostics')?.textContent?.includes('Baseline mode') ?? false,
      };
    });

    expect(baselineState.visualDirected).toBe(false);
    expect(baselineState.previewStatus).toBe('baseline-disabled');
    expect(baselineState.previewDiagnostic).toBe(true);
    expect(baselineState.composerBaselineNotice).toBe(false);
    expect(baselineState.diagnosticsBaselineNotice).toBe(true);

    await page.close();
  }, 30000);

  it('reloads AJKit style preview on mode switch', async () => {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const previewExperiments: string[] = [];
    page.on('request', (request) => {
      if (new URL(request.url()).pathname === '/api/ajkit/style-preview') {
        const body = JSON.parse(request.postData() ?? '{}') as { experiment?: string };
        if (body.experiment) {
          previewExperiments.push(body.experiment);
        }
      }
    });

    await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => document.querySelector('.a2ui-mobile-frame')?.getAttribute('data-a2ui-style-preview-status') === 'applied');
    const restaurantHostBackground = await page.evaluate(() => {
      const host = document.querySelector<HTMLElement>('.surface-frame.mobile-hosted');
      const styles = host ? window.getComputedStyle(host) : null;

      return {
        mode: host?.getAttribute('data-a2ui-host-mode'),
        backgroundColor: styles?.backgroundColor ?? null,
        backgroundImage: styles?.backgroundImage ?? null,
      };
    });

    await page.getByLabel('Experiment mode').selectOption('travel');
    await page.waitForSelector('text=Generate a weekend city itinerary UI from the local Gemma model.');
    await page.waitForFunction(() => {
      const frame = document.querySelector('.a2ui-mobile-frame');
      return (
        frame?.classList.contains('visual-directed') &&
        frame?.getAttribute('data-a2ui-style-preview-status') === 'applied' &&
        document.body.innerText.includes('Style preview') &&
        document.body.innerText.includes('applied via loopback-http')
      );
    });
    const travelHostBackground = await page.evaluate(() => {
      const host = document.querySelector<HTMLElement>('.surface-frame.mobile-hosted');
      const styles = host ? window.getComputedStyle(host) : null;

      return {
        mode: host?.getAttribute('data-a2ui-host-mode'),
        backgroundColor: styles?.backgroundColor ?? null,
        backgroundImage: styles?.backgroundImage ?? null,
        actionLogBackground: window.getComputedStyle(document.querySelector<HTMLElement>('.action-log')!).backgroundColor,
      };
    });

    await page.getByLabel('Experiment mode').selectOption('candidate-review');
    await page.waitForSelector('text=Generate a hiring candidate review UI from the local Gemma model.');
    await page.waitForFunction(() => {
      const frame = document.querySelector('.a2ui-mobile-frame');
      return (
        frame?.classList.contains('visual-directed') &&
        frame?.getAttribute('data-a2ui-style-preview-status') === 'applied' &&
        document.body.innerText.includes('Style preview') &&
        document.body.innerText.includes('applied via loopback-http')
      );
    });
    const candidateHostBackground = await page.evaluate(() => {
      const host = document.querySelector<HTMLElement>('.surface-frame.mobile-hosted');
      const styles = host ? window.getComputedStyle(host) : null;
      const beforeStyles = host ? window.getComputedStyle(host, '::before') : null;

      return {
        mode: host?.getAttribute('data-a2ui-host-mode'),
        backgroundColor: styles?.backgroundColor ?? null,
        backgroundImage: styles?.backgroundImage ?? null,
        beforeBackgroundImage: beforeStyles?.backgroundImage ?? null,
        beforeOpacity: beforeStyles?.opacity ?? null,
      };
    });

    await page.getByLabel('Experiment mode').selectOption('issue-triage');
    await page.waitForSelector('text=Generate an engineering issue triage UI from the local Gemma model.');
    await page.waitForFunction(() => {
      const frame = document.querySelector('.a2ui-mobile-frame');
      return (
        frame?.classList.contains('visual-directed') &&
        frame?.getAttribute('data-a2ui-style-preview-status') === 'applied' &&
        document.body.innerText.includes('Style preview') &&
        document.body.innerText.includes('applied via loopback-http')
      );
    });
    const issueHostBackground = await page.evaluate(() => {
      const host = document.querySelector<HTMLElement>('.surface-frame.mobile-hosted');
      const styles = host ? window.getComputedStyle(host) : null;

      return {
        mode: host?.getAttribute('data-a2ui-host-mode'),
        backgroundColor: styles?.backgroundColor ?? null,
        backgroundImage: styles?.backgroundImage ?? null,
        backgroundSize: styles?.backgroundSize ?? null,
        backgroundRepeat: styles?.backgroundRepeat ?? null,
      };
    });

    await page.getByLabel('Experiment mode').selectOption('event-ops');
    await page.waitForSelector('text=Generate an event operations UI from the local Gemma model.');
    await page.waitForFunction(() => {
      const frame = document.querySelector('.a2ui-mobile-frame');
      return (
        frame?.classList.contains('visual-directed') &&
        frame?.getAttribute('data-a2ui-style-preview-status') === 'applied' &&
        document.body.innerText.includes('Style preview') &&
        document.body.innerText.includes('applied via loopback-http')
      );
    });
    const eventHostBackground = await page.evaluate(() => {
      const host = document.querySelector<HTMLElement>('.surface-frame.mobile-hosted');
      const styles = host ? window.getComputedStyle(host) : null;

      return {
        mode: host?.getAttribute('data-a2ui-host-mode'),
        backgroundColor: styles?.backgroundColor ?? null,
        backgroundImage: styles?.backgroundImage ?? null,
        backgroundSize: styles?.backgroundSize ?? null,
        backgroundRepeat: styles?.backgroundRepeat ?? null,
      };
    });

    await page.getByLabel('Experiment mode').selectOption('lesson-plan');
    await page.waitForSelector('text=Generate an adaptive lesson planning UI from the local Gemma model.');
    await page.waitForFunction(() => {
      const frame = document.querySelector('.a2ui-mobile-frame');
      return (
        frame?.classList.contains('visual-directed') &&
        frame?.getAttribute('data-a2ui-style-preview-status') === 'applied' &&
        document.body.innerText.includes('Style preview') &&
        document.body.innerText.includes('applied via loopback-http')
      );
    });
    const lessonHostBackground = await page.evaluate(() => {
      const host = document.querySelector<HTMLElement>('.surface-frame.mobile-hosted');
      const styles = host ? window.getComputedStyle(host) : null;

      return {
        mode: host?.getAttribute('data-a2ui-host-mode'),
        backgroundColor: styles?.backgroundColor ?? null,
        backgroundImage: styles?.backgroundImage ?? null,
        backgroundSize: styles?.backgroundSize ?? null,
        backgroundRepeat: styles?.backgroundRepeat ?? null,
      };
    });

    await page.getByLabel('Experiment mode').selectOption('home-project');
    await page.waitForSelector('text=Generate a home project planning UI from the local Gemma model.');
    await page.waitForFunction(() => {
      const frame = document.querySelector('.a2ui-mobile-frame');
      return (
        frame?.classList.contains('visual-directed') &&
        frame?.getAttribute('data-a2ui-style-preview-status') === 'applied' &&
        document.body.innerText.includes('Style preview') &&
        document.body.innerText.includes('applied via loopback-http')
      );
    });
    const homeHostBackground = await page.evaluate(() => {
      const host = document.querySelector<HTMLElement>('.surface-frame.mobile-hosted');
      const styles = host ? window.getComputedStyle(host) : null;

      return {
        mode: host?.getAttribute('data-a2ui-host-mode'),
        backgroundColor: styles?.backgroundColor ?? null,
        backgroundImage: styles?.backgroundImage ?? null,
        backgroundSize: styles?.backgroundSize ?? null,
        backgroundRepeat: styles?.backgroundRepeat ?? null,
      };
    });

    expect(previewExperiments).toEqual(expect.arrayContaining(['restaurant', 'travel', 'candidate-review', 'issue-triage', 'event-ops', 'lesson-plan', 'home-project']));
    expect(restaurantHostBackground.mode).toBe('restaurant');
    expect(restaurantHostBackground.backgroundColor).toBe('rgb(248, 242, 234)');
    expect(travelHostBackground.mode).toBe('travel');
    expect(travelHostBackground.backgroundColor).toBe('rgb(6, 18, 24)');
    expect(travelHostBackground.backgroundImage).toContain('radial-gradient');
    expect(travelHostBackground.backgroundImage).toContain('repeating-linear-gradient');
    expect(travelHostBackground.backgroundImage).not.toBe(restaurantHostBackground.backgroundImage);
    expect(candidateHostBackground.mode).toBe('candidate-review');
    expect(candidateHostBackground.backgroundColor).toBe('rgb(16, 42, 70)');
    expect(candidateHostBackground.backgroundImage).toBe('none');
    expect(candidateHostBackground.beforeBackgroundImage).toBe('none');
    expect(candidateHostBackground.beforeOpacity).toBe('0');
    expect(issueHostBackground.mode).toBe('issue-triage');
    expect(issueHostBackground.backgroundColor).toBe('rgb(247, 251, 255)');
    expect(issueHostBackground.backgroundImage).toContain('rgba(254, 240, 138');
    expect(issueHostBackground.backgroundImage).toContain('rgba(186, 230, 253');
    expect(issueHostBackground.backgroundImage).toContain('repeating-linear-gradient');
    expect(issueHostBackground.backgroundSize).toContain('86px 72px');
    expect(issueHostBackground.backgroundRepeat).toContain('no-repeat');
    expect(eventHostBackground.mode).toBe('event-ops');
    expect(eventHostBackground.backgroundColor).toBe('rgb(248, 250, 252)');
    expect(eventHostBackground.backgroundImage).toContain('rgba(59, 130, 246');
    expect(eventHostBackground.backgroundImage).toContain('rgba(254, 240, 138');
    expect(eventHostBackground.backgroundImage).toContain('repeating-linear-gradient');
    expect(eventHostBackground.backgroundSize).toContain('92px 54px');
    expect(eventHostBackground.backgroundRepeat).toContain('no-repeat');
    expect(lessonHostBackground.mode).toBe('lesson-plan');
    expect(lessonHostBackground.backgroundColor).toBe('rgb(246, 251, 248)');
    expect(lessonHostBackground.backgroundImage).toContain('rgba(203, 213, 225');
    expect(lessonHostBackground.backgroundImage).toContain('rgba(37, 99, 235');
    expect(lessonHostBackground.backgroundImage).toContain('rgba(15, 23, 42');
    expect(lessonHostBackground.backgroundSize).toContain('90px 22px');
    expect(lessonHostBackground.backgroundRepeat).toContain('no-repeat');
    expect(homeHostBackground.mode).toBe('home-project');
    expect(homeHostBackground.backgroundColor).toBe('rgb(200, 148, 93)');
    expect(homeHostBackground.backgroundImage).toContain('rgba(51, 65, 85');
    expect(homeHostBackground.backgroundImage).toContain('rgba(71, 85, 105');
    expect(homeHostBackground.backgroundImage).toContain('repeating-linear-gradient');
    expect(homeHostBackground.backgroundSize).toContain('118px 24px');
    expect(homeHostBackground.backgroundRepeat).toContain('repeat');
    expect(travelHostBackground.actionLogBackground).toBe('rgb(255, 255, 255)');

    await page.close();
  }, 30000);

  it('lets generated AJKit tokens override the idle style preview tokens', async () => {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });

    await page.route('**/api/ajkit/style-preview', async (route) => {
      const upstream = await route.fetch();
      const payload = await upstream.json();
      const urgentTokens = {
        accentPrimary: '#B91C1C',
        accentSecondary: '#A16207',
        surface: '#FFFBFA',
        surfaceMuted: '#FEE2E2',
        text: '#18181B',
        border: '#FCA5A5',
        focusRing: '#DC2626',
      };
      payload.visualDirective = {
        ...payload.visualDirective,
        visual_profile_id: 'state.urgent.v1',
        tokens: urgentTokens,
      };
      payload.experienceDirective = {
        ...payload.experienceDirective,
        visual: {
          ...payload.experienceDirective.visual,
          visual_profile_id: 'state.urgent.v1',
          tokens: urgentTokens,
        },
      };

      await route.fulfill({
        status: upstream.status(),
        contentType: 'application/json',
        body: JSON.stringify(payload),
      });
    });

    await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction(() => {
      const frame = document.querySelector<HTMLElement>('.a2ui-mobile-frame');
      return window.getComputedStyle(frame!).getPropertyValue('--a2ui-token-accent-primary').trim() === '#B91C1C';
    });

    await page.getByRole('button', { name: 'Generate' }).click();
    await page.waitForSelector('text=Dinner near Hayes Valley');
    await page.waitForFunction(() => document.body.innerText.includes('profile pass'));

    const generatedState = await page.evaluate(() => {
      const frame = document.querySelector<HTMLElement>('.a2ui-mobile-frame');
      const styles = frame ? window.getComputedStyle(frame) : null;

      return {
        token: styles?.getPropertyValue('--a2ui-token-accent-primary').trim(),
        stylePreviewed: frame?.classList.contains('style-previewed'),
        previewStatus: frame?.getAttribute('data-a2ui-style-preview-status'),
        visualProfile: frame?.getAttribute('data-a2ui-visual-profile'),
        profilePass: document.body.innerText.includes('profile pass'),
      };
    });

    expect(generatedState.token).toBe('#111111');
    expect(generatedState.stylePreviewed).toBe(false);
    expect(generatedState.previewStatus).toBeNull();
    expect(generatedState.visualProfile).toBe('neutral.default.v1');
    expect(generatedState.profilePass).toBe(true);

    await page.close();
  }, 30000);

  it('clears generated state and action history when the product mode changes', async () => {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });

    await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
    await page.getByRole('button', { name: 'Generate' }).click();
    await page.waitForSelector('text=Dinner near Hayes Valley');

    await page.getByRole('button', { name: 'Confirm reservation' }).click();
    await page.waitForSelector('text=Reservation confirmation ready');
    await page.waitForFunction(() => document.body.innerText.includes('confirm-reservation'));

    await page.getByLabel('Experiment mode').selectOption('travel');
    await page.waitForSelector('text=Generate a weekend city itinerary UI from the local Gemma model.');

    const modeChangeState = await page.evaluate(() => ({
      selectedMode: (document.querySelector('#experiment-select') as HTMLSelectElement | null)?.value,
      prompt: (document.querySelector('#prompt') as HTMLTextAreaElement | null)?.value,
      actionLogCleared:
        document.body.innerText.includes('0 events') &&
        !document.body.innerText.includes('confirm-reservation') &&
        !document.body.innerText.includes('refine-search'),
      oldSurfaceCleared: !document.body.innerText.includes('Dinner near Hayes Valley'),
      schemaWaiting: document.body.innerText.includes('Schema') && document.body.innerText.includes('waiting'),
      renderWaiting: document.body.innerText.includes('Render') && document.body.innerText.includes('waiting'),
      emptyStateUpdated: document.body.innerText.includes('Generate a weekend city itinerary UI from the local Gemma model.'),
    }));

    expect(modeChangeState.selectedMode).toBe('travel');
    expect(modeChangeState.prompt).toContain('Portland');
    expect(modeChangeState.actionLogCleared).toBe(true);
    expect(modeChangeState.oldSurfaceCleared).toBe(true);
    expect(modeChangeState.schemaWaiting).toBe(true);
    expect(modeChangeState.renderWaiting).toBe(true);
    expect(modeChangeState.emptyStateUpdated).toBe(true);

    await page.close();
  }, 30000);

  it('keeps AJKit visual direction from narrowing product action affordances', async () => {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });

    await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
    await page.getByLabel('AJKit MCP').check();
    await page.getByRole('button', { name: 'Generate' }).click();
    await page.waitForSelector('text=Dinner near Hayes Valley');
    await page.waitForFunction(() => document.body.innerText.includes('profile pass'));

    const restaurantActions = await page.evaluate(() => ({
      confirmVisible: document.body.innerText.includes('Confirm reservation'),
      refineVisible: document.body.innerText.includes('Refine search'),
      visualProfileShown: document.body.innerText.includes('Visual profile'),
    }));

    expect(restaurantActions.confirmVisible).toBe(true);
    expect(restaurantActions.refineVisible).toBe(true);
    expect(restaurantActions.visualProfileShown).toBe(true);

    await page.getByLabel('Experiment mode').selectOption('travel');
    await page.getByRole('button', { name: 'Generate' }).click();
    await page.waitForSelector('text=Portland weekend');
    await page.waitForFunction(() => document.body.innerText.includes('profile pass'));

    const travelActions = await page.evaluate(() => ({
      saveVisible: document.body.innerText.includes('Save itinerary'),
      refineVisible: document.body.innerText.includes('Refine budget'),
      swapVisible: document.body.innerText.includes('Swap activity'),
      visualProfileShown: document.body.innerText.includes('Visual profile'),
      authorityShown:
        document.body.innerText.includes('Authority') &&
        document.body.innerText.includes('pass / test') &&
        document.body.innerText.includes('AJKit authority packet'),
      latencyShown: document.body.innerText.includes('Latency target') && document.body.innerText.includes('pass'),
      stageTimingsShown:
        (document.body.textContent ?? '').includes('Stage timings') &&
        (document.body.textContent ?? '').includes('experienceDirectiveMs') &&
        (document.body.textContent ?? '').includes('compileMessagesMs'),
      noQuietFallback: !document.body.innerText.includes('directive-fallback:'),
    }));

    expect(travelActions.saveVisible).toBe(true);
    expect(travelActions.refineVisible).toBe(true);
    expect(travelActions.swapVisible).toBe(true);
    expect(travelActions.visualProfileShown).toBe(true);
    expect(travelActions.authorityShown).toBe(true);
    expect(travelActions.latencyShown).toBe(true);
    expect(travelActions.stageTimingsShown).toBe(true);
    expect(travelActions.noQuietFallback).toBe(true);

    await page.close();
  }, 30000);

  it('shows governed Travel warnings when the directive falls back', async () => {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });

    await page.route('**/api/generate-ui', async (route) => {
      const requestBody = JSON.parse(route.request().postData() ?? '{}') as { experiment?: string };
      const upstream = await route.fetch();
      const payload = await upstream.json();

      if (requestBody.experiment === 'travel') {
        const authorityPacket = payload.authorityPacket ?? payload.experienceDirective?.provenance?.authority_packet;
        payload.experienceDirective = {
          ...payload.experienceDirective,
          provenance: {
            ...payload.experienceDirective.provenance,
            model_provider: 'fallback',
            model: 'validated-neutral-fallback',
            fallback_reason: 'LM Studio directive JSON repair failed after 2 attempts',
            authority_packet: {
              ...authorityPacket,
              transport: 'validated-neutral-fallback',
              directive: {
                ...authorityPacket.directive,
                provider: 'fallback',
                model: 'validated-neutral-fallback',
                fallback: true,
                fallbackReason: 'LM Studio directive JSON repair failed after 2 attempts',
                attempts: 2,
              },
            },
          },
        };
        payload.experienceDirectiveMetadata = {
          ...payload.experienceDirectiveMetadata,
          transport: 'validated-neutral-fallback',
          fallbackReason: 'LM Studio directive JSON repair failed after 2 attempts',
        };
        payload.authorityPacket = payload.experienceDirective.provenance.authority_packet;
        payload.warnings = [
          'directive-fallback: AJKit directive fell back to a validated neutral profile: LM Studio directive JSON repair failed after 2 attempts',
        ];
      }

      await route.fulfill({
        status: upstream.status(),
        contentType: 'application/json',
        body: JSON.stringify(payload),
      });
    });

    await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
    await page.getByLabel('Experiment mode').selectOption('travel');
    await page.getByRole('button', { name: 'Generate' }).click();
    await page.waitForSelector('text=Portland weekend');
    await page.waitForSelector('text=Governed with warnings');

    const warningState = await page.evaluate(() => ({
      proofWarning: document.body.innerText.includes('Governed with warnings'),
      warningVisible: document.body.innerText.includes('directive-fallback:'),
      fallbackVisible:
        document.body.innerText.includes('Fallback') &&
        document.body.innerText.includes('LM Studio directive JSON repair failed after 2 attempts'),
      authorityFallback:
        document.body.innerText.includes('Authority') &&
        document.body.innerText.includes('pass / fallback'),
    }));

    expect(warningState.proofWarning).toBe(true);
    expect(warningState.warningVisible).toBe(true);
    expect(warningState.fallbackVisible).toBe(true);
    expect(warningState.authorityFallback).toBe(true);

    await page.close();
  }, 30000);

  it('regenerates the normal product surface after a generated action click', async () => {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const generatePostData: string[] = [];

    page.on('request', (request) => {
      if (new URL(request.url()).pathname === '/api/generate-ui') {
        generatePostData.push(request.postData() ?? '');
      }
    });

    await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
    await page.getByLabel('Experiment mode').selectOption('issue-triage');
    await page.getByLabel('AJKit MCP').check();
    await page.getByRole('button', { name: 'Generate' }).click();
    await page.waitForSelector('text=Payments reliability issue triage');
    await page.waitForFunction(() => document.body.innerText.includes('profile pass'));

    await page.getByRole('button', { name: 'Assign owner' }).click();
    await page.waitForSelector('text=Payments reliability issue triage - owner assignment prepared');
    await page.waitForFunction(() => document.body.innerText.includes('assign-owner'));

    const continuationState = await page.evaluate(() => ({
      actionLogged: document.body.innerText.includes('assign-owner'),
      updatedSurface: document.body.innerText.includes('owner assignment prepared'),
      noExternalSideEffectCopy: document.body.innerText.includes('no external tracking system has been changed'),
      elevatedSurface:
        document.querySelector('.a2ui-mobile-frame')?.classList.contains('visual-directed') &&
        document
          .querySelector('.a2ui-mobile-frame')
          ?.getAttribute('data-a2ui-visual-profile') === 'neutral.default.v1',
      validationShown: document.body.innerText.includes('Profile validation') && document.body.innerText.includes('profile pass'),
      transportShown: document.body.innerText.includes('Transport') && document.body.innerText.includes('loopback-http'),
    }));

    expect(generatePostData).toHaveLength(2);
    expect(generatePostData[0]).toContain('"experiment":"issue-triage"');
    expect(generatePostData[0]).toContain('"ajkitMcpEnabled":true');
    expect(generatePostData[1]).toContain('Continue Issue Triage after client action');
    expect(generatePostData[1]).toContain('assign-owner');
    expect(generatePostData[1]).toContain('issue-action-assign-owner');
    expect(generatePostData[1]).toContain('Packet JSON');
    expect(generatePostData[1]).toContain('actionContext is authoritative');
    expect(generatePostData[1]).toContain('do not claim external side effects happened');
    expect(continuationState.actionLogged).toBe(true);
    expect(continuationState.updatedSurface).toBe(true);
    expect(continuationState.noExternalSideEffectCopy).toBe(true);
    expect(continuationState.elevatedSurface).toBe(true);
    expect(continuationState.validationShown).toBe(true);
    expect(continuationState.transportShown).toBe(true);

    await page.close();
  }, 30000);

  it('keeps Restaurant continuations elevated when AJKit MCP is enabled', async () => {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const generatePostData: string[] = [];

    page.on('request', (request) => {
      if (new URL(request.url()).pathname === '/api/generate-ui') {
        generatePostData.push(request.postData() ?? '');
      }
    });

    await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
    await page.getByLabel('AJKit MCP').check();
    await page.getByRole('button', { name: 'Generate' }).click();
    await page.waitForSelector('text=Dinner near Hayes Valley');
    await page.waitForFunction(() => document.body.innerText.includes('profile pass'));

    await page.getByRole('button', { name: 'Confirm reservation' }).click();
    await page.waitForSelector('text=Reservation confirmation ready');
    await page.waitForFunction(() => document.body.innerText.includes('confirm-reservation'));

    const continuationState = await page.evaluate(() => ({
      updatedSurface: document.body.innerText.includes('confirmation ready'),
      actionLogged: document.body.innerText.includes('confirm-reservation'),
      noUnapprovedAction: !document.body.innerText.includes('view-reservation'),
      elevatedSurface:
        document.querySelector('.a2ui-mobile-frame')?.classList.contains('visual-directed') &&
        document
          .querySelector('.a2ui-mobile-frame')
          ?.getAttribute('data-a2ui-visual-profile') === 'neutral.default.v1',
      validationShown: document.body.innerText.includes('Profile validation') && document.body.innerText.includes('profile pass'),
    }));

    expect(generatePostData).toHaveLength(2);
    expect(generatePostData[0]).toContain('"experiment":"restaurant"');
    expect(generatePostData[0]).toContain('"ajkitMcpEnabled":true');
    expect(generatePostData[1]).toContain('Continue Restaurant after client action');
    expect(generatePostData[1]).toContain('Allowed actions: confirm-reservation, refine-search.');
    expect(generatePostData[1]).toContain('"ajkitMcpEnabled":true');
    expect(generatePostData[1]).toContain('"booking":{"partySize":"2"');
    expect(generatePostData[1]).not.toContain('"path":"/booking"');
    expect(continuationState.updatedSurface).toBe(true);
    expect(continuationState.actionLogged).toBe(true);
    expect(continuationState.noUnapprovedAction).toBe(true);
    expect(continuationState.elevatedSurface).toBe(true);
    expect(continuationState.validationShown).toBe(true);

    await page.close();
  }, 30000);

  it('keeps the current Restaurant surface visible when an AJKit continuation repair fails', async () => {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    let generateCount = 0;

    await page.route('**/api/generate-ui', async (route) => {
      generateCount += 1;
      if (generateCount === 2) {
        await route.fulfill({
          status: 422,
          contentType: 'application/json',
          body: JSON.stringify({
            error: 'AJKit profile repair failed profile validation.',
            profileRepair: { attempted: true, status: 'failed', issueCount: 1 },
          }),
        });
        return;
      }

      await route.continue();
    });

    await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
    await page.getByLabel('AJKit MCP').check();
    await page.getByRole('button', { name: 'Generate' }).click();
    await page.waitForSelector('text=Dinner near Hayes Valley');
    await page.waitForFunction(() => document.body.innerText.includes('profile pass'));

    await page.getByRole('button', { name: 'Confirm reservation' }).click();
    await page.waitForSelector('text=AJKit profile repair failed profile validation.');

    const failureState = await page.evaluate(() => ({
      oldSurfaceStillVisible: document.body.innerText.includes('Dinner near Hayes Valley'),
      actionLogged: document.body.innerText.includes('confirm-reservation'),
      diagnosticsError: document.body.innerText.includes('Error') && document.body.innerText.includes('AJKit profile repair failed'),
      elevatedSurface:
        document.querySelector('.a2ui-mobile-frame')?.classList.contains('visual-directed') &&
        document
          .querySelector('.a2ui-mobile-frame')
          ?.getAttribute('data-a2ui-visual-profile') === 'neutral.default.v1',
    }));

    expect(generateCount).toBe(2);
    expect(failureState.oldSurfaceStillVisible).toBe(true);
    expect(failureState.actionLogged).toBe(true);
    expect(failureState.diagnosticsError).toBe(true);
    expect(failureState.elevatedSurface).toBe(true);

    await page.close();
  }, 30000);

  it('regenerates generated actions without profile diagnostics when AJKit MCP is disabled', async () => {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });
    const generatePostData: string[] = [];

    page.on('request', (request) => {
      if (new URL(request.url()).pathname === '/api/generate-ui') {
        generatePostData.push(request.postData() ?? '');
      }
    });

    await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
    await page.getByLabel('Experiment mode').selectOption('issue-triage');
    await page.getByLabel('AJKit MCP').uncheck();
    await page.getByRole('button', { name: 'Generate' }).click();
    await page.waitForSelector('text=Payments reliability issue triage');

    await page.getByRole('button', { name: 'Assign owner' }).click();
    await page.waitForSelector('text=Payments reliability issue triage - owner assignment prepared');

    const disabledState = await page.evaluate(() => ({
      actionLogged: document.body.innerText.includes('assign-owner'),
      ajkitDisabled: document.body.innerText.includes('AJKit MCP') && document.body.innerText.includes('disabled'),
      profileDiagnosticsHidden: !document.body.innerText.includes('Profile validation'),
      elevatedSurface: Boolean(document.querySelector('.a2ui-mobile-frame.visual-directed')),
    }));

    expect(generatePostData).toHaveLength(2);
    expect(generatePostData[0]).toContain('"ajkitMcpEnabled":false');
    expect(generatePostData[1]).toContain('Continue Issue Triage after client action');
    expect(generatePostData[1]).toContain('"ajkitMcpEnabled":false');
    expect(disabledState.actionLogged).toBe(true);
    expect(disabledState.ajkitDisabled).toBe(true);
    expect(disabledState.profileDiagnosticsHidden).toBe(true);
    expect(disabledState.elevatedSurface).toBe(false);

    await page.close();
  }, 30000);

  it('lets the normal product generator enable live AJKit MCP profile validation', async () => {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });

    await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
    await page.getByLabel('Experiment mode').selectOption('issue-triage');
    await page.getByLabel('AJKit MCP').check();
    await page.getByRole('button', { name: 'Generate' }).click();
    await page.waitForSelector('text=Payments reliability issue triage');
    await page.waitForFunction(() => document.body.innerText.includes('profile pass'));

    const ajkitState = await page.evaluate(() => ({
      checked: (document.querySelector('.toolbar-toggle input') as HTMLInputElement | null)?.checked,
      surfaceProofShown: Boolean(document.querySelector('.surface-frame .ajkit-proof-strip')),
      elevatedSurface:
        document.querySelector('.a2ui-mobile-frame')?.classList.contains('visual-directed') &&
        document
          .querySelector('.a2ui-mobile-frame')
          ?.getAttribute('data-a2ui-visual-profile') === 'neutral.default.v1',
      elevatedControls: (() => {
        const button = Array.from(
          document.querySelectorAll<HTMLButtonElement>('.a2ui-mobile-device.visual-directed .a2ui-host-action-slot button'),
        ).find((candidate) => candidate.textContent?.includes('Assign owner'));
        const input = document.querySelector<HTMLInputElement>('.a2ui-mobile-frame.visual-directed input');
        const label = document.querySelector<HTMLLabelElement>('.a2ui-mobile-frame.visual-directed label');
        const buttonStyles = button ? window.getComputedStyle(button) : null;
        const inputStyles = input ? window.getComputedStyle(input) : null;
        const labelStyles = label ? window.getComputedStyle(label) : null;

        return {
          buttonBackground: buttonStyles?.backgroundColor,
          buttonColor: buttonStyles?.color,
          buttonRadius: buttonStyles?.borderRadius,
          inputDisplay: inputStyles?.display,
          inputRadius: inputStyles?.borderRadius,
          inputHeight: input ? Math.round(input.getBoundingClientRect().height) : 0,
          labelDisplay: labelStyles?.display,
        };
      })(),
      recipeShown: document.body.innerText.includes('Visual profile') && document.body.innerText.includes('neutral.default.v1'),
      sourceShown: document.body.innerText.includes('Source') && document.body.innerText.includes('live'),
      transportShown: document.body.innerText.includes('Transport') && document.body.innerText.includes('loopback-http'),
      profileIdShown: document.body.innerText.includes('Profile ID') && document.body.innerText.includes('issue-triage.a2ui-generation-profile.v0_1'),
      endpointShown: document.body.innerText.includes('Endpoint') && document.body.innerText.includes('http://127.0.0.1:8765/mcp'),
      exporterShown: document.body.innerText.includes('Exported by') && document.body.innerText.includes('agenticjudgmentkit-mcp'),
      validationShown: document.body.innerText.includes('Profile validation') && document.body.innerText.includes('profile pass'),
    }));

    expect(ajkitState.checked).toBe(true);
    expect(ajkitState.surfaceProofShown).toBe(false);
    expect(ajkitState.elevatedSurface).toBe(true);
    expect(ajkitState.elevatedControls).toMatchObject({
      buttonBackground: 'rgb(17, 17, 17)',
      buttonColor: 'rgb(255, 255, 255)',
      buttonRadius: '6px',
      inputDisplay: 'block',
      inputRadius: '6px',
      labelDisplay: 'block',
    });
    expect(ajkitState.elevatedControls.inputHeight).toBeGreaterThanOrEqual(38);
    expect(ajkitState.recipeShown).toBe(true);
    expect(ajkitState.sourceShown).toBe(true);
    expect(ajkitState.transportShown).toBe(true);
    expect(ajkitState.profileIdShown).toBe(true);
    expect(ajkitState.endpointShown).toBe(true);
    expect(ajkitState.exporterShown).toBe(true);
    expect(ajkitState.validationShown).toBe(true);

    await page.close();
  }, 30000);

  it('renders AJKit-elevated candidate-review actions with one filled primary and outline secondary buttons', async () => {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });

    await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
    await page.getByLabel('Experiment mode').selectOption('candidate-review');
    await page.getByLabel('AJKit MCP').check();
    await page.getByRole('button', { name: 'Generate' }).click();
    await page.waitForSelector('text=Senior Product Designer candidate review');
    await page.waitForFunction(() => document.body.innerText.includes('profile pass'));

    await page.getByRole('button', { name: 'Request more signal' }).hover();

    const actionStyles = await page.evaluate(() => {
      const readButton = (label: string) => {
        const button = Array.from(
          document.querySelectorAll<HTMLButtonElement>('.a2ui-mobile-device.visual-directed .a2ui-host-action-slot button'),
        ).find((candidate) => candidate.textContent?.trim() === label);

        if (!button) {
          return null;
        }

        const styles = window.getComputedStyle(button);
        const labelElement = button.querySelector('.body, .h1, .h2, .h3, .h4, .h5, .caption');
        const labelStyles = labelElement ? window.getComputedStyle(labelElement) : null;

        return {
          backgroundColor: styles.backgroundColor,
          borderColor: styles.borderColor,
          color: styles.color,
          labelColor: labelStyles?.color ?? styles.color,
        };
      };

      return {
        primary: readButton('Advance candidate'),
        secondary: readButton('Schedule panel'),
        hoveredSecondary: readButton('Request more signal'),
        filledActionCount: ['Advance candidate', 'Schedule panel', 'Request more signal'].filter((label) => {
          const button = Array.from(
            document.querySelectorAll<HTMLButtonElement>('.a2ui-mobile-device.visual-directed .a2ui-host-action-slot button'),
          ).find((candidate) => candidate.textContent?.trim() === label);

          return button ? window.getComputedStyle(button).backgroundColor === 'rgb(17, 17, 17)' : false;
        }).length,
      };
    });

    expect(actionStyles.primary).toMatchObject({
      backgroundColor: 'rgb(17, 17, 17)',
      borderColor: 'rgb(17, 17, 17)',
      color: 'rgb(255, 255, 255)',
      labelColor: 'rgb(255, 255, 255)',
    });
    expect(actionStyles.secondary).toMatchObject({
      backgroundColor: 'rgb(255, 255, 255)',
      borderColor: 'rgb(212, 212, 216)',
      color: 'rgb(17, 17, 17)',
      labelColor: 'rgb(17, 17, 17)',
    });
    expect(actionStyles.hoveredSecondary).toMatchObject({
      backgroundColor: 'rgb(244, 244, 245)',
      borderColor: 'rgb(113, 113, 122)',
      color: 'rgb(17, 17, 17)',
      labelColor: 'rgb(17, 17, 17)',
    });
    expect(actionStyles.filledActionCount).toBe(1);

    await page.close();
  }, 30000);

  it('renders the travel inspector surface with tabs and logs a travel action', async () => {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });

    await page.goto(`${baseUrl}/?a2uiInspector=profile&surface=travel`, {
      waitUntil: 'domcontentloaded',
    });
    await page.waitForSelector('text=A2UI Generation Profile Inspector');
    await page.waitForSelector('text=Portland weekend');
    await page.waitForSelector('text=Daily itinerary');
    await page.waitForSelector('text=Day 1');
    await page.getByRole('button', { name: 'Save itinerary' }).click();
    await page.waitForFunction(() => document.body.innerText.includes('save-itinerary'));

    const travelState = await page.evaluate(() => ({
      actionLogged: document.body.innerText.includes('save-itinerary'),
      validationPassed: document.body.innerText.includes('profile pass'),
      hasTabs: document.body.innerText.includes('Day 1') && document.body.innerText.includes('Day 2'),
      hasModeSwitch: Boolean(document.querySelector('.mode-switch')),
    }));

    expect(travelState.actionLogged).toBe(true);
    expect(travelState.validationPassed).toBe(true);
    expect(travelState.hasTabs).toBe(true);
    expect(travelState.hasModeSwitch).toBe(false);

    await page.close();
  }, 30000);

  it('lets the inspector switch between product surfaces without editing the URL manually', async () => {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });

    await page.goto(`${baseUrl}/?a2uiInspector=profile`, {
      waitUntil: 'domcontentloaded',
    });
    await page.waitForSelector('text=Dinner near Hayes Valley');
    await page.getByRole('button', { name: 'Travel' }).click();
    await page.waitForSelector('text=Portland weekend');

    const inspectorState = await page.evaluate(() => ({
      url: window.location.search,
      showsTravel: document.body.innerText.includes('Portland weekend'),
      showsRestaurant: document.body.innerText.includes('Dinner near Hayes Valley'),
      hasInspectorSwitch: Boolean(document.querySelector('.inspector-switch')),
      hasProductModeSwitch: Boolean(document.querySelector('.mode-switch')),
    }));

    expect(inspectorState.url).toContain('surface=travel');
    expect(inspectorState.showsTravel).toBe(true);
    expect(inspectorState.showsRestaurant).toBe(false);
    expect(inspectorState.hasInspectorSwitch).toBe(true);
    expect(inspectorState.hasProductModeSwitch).toBe(false);

    await page.close();
  }, 30000);

  it('lets the inspector switch between fixture and live profile sources without editing the URL manually', async () => {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });

    await page.goto(`${baseUrl}/?a2uiInspector=profile&surface=issue-triage`, {
      waitUntil: 'domcontentloaded',
    });
    await page.waitForSelector('text=A2UI Generation Profile Inspector');

    await page.getByRole('button', { name: 'Live' }).click();
    await page.waitForFunction(() => {
      const params = new URLSearchParams(window.location.search);
      return params.get('source') === 'live' && document.body.innerText.includes('loopback-http');
    });

    const liveState = await page.evaluate(() => ({
      url: window.location.search,
      activeSource: document.querySelector('.source-switch .mode-option.active')?.textContent?.trim(),
      sourceShown: document.body.innerText.includes('Source') && document.body.innerText.includes('live'),
      transportShown: document.body.innerText.includes('Transport') && document.body.innerText.includes('loopback-http'),
    }));

    expect(liveState.url).toContain('source=live');
    expect(liveState.activeSource).toBe('Live');
    expect(liveState.sourceShown).toBe(true);
    expect(liveState.transportShown).toBe(true);

    await page.getByRole('button', { name: 'Fixture' }).click();
    await page.waitForFunction(() => {
      const params = new URLSearchParams(window.location.search);
      return (
        !params.has('source') &&
        document.querySelector('.source-switch .mode-option.active')?.textContent?.trim() === 'Fixture' &&
        document.body.innerText.includes('fixture')
      );
    });

    const fixtureState = await page.evaluate(() => ({
      url: window.location.search,
      activeSource: document.querySelector('.source-switch .mode-option.active')?.textContent?.trim(),
      sourceShown: document.body.innerText.includes('Source') && document.body.innerText.includes('fixture'),
      transportShown: document.body.innerText.includes('Transport') && document.body.innerText.includes('fixture'),
    }));

    expect(fixtureState.url).not.toContain('source=');
    expect(fixtureState.activeSource).toBe('Fixture');
    expect(fixtureState.sourceShown).toBe(true);
    expect(fixtureState.transportShown).toBe(true);

    await page.close();
  }, 30000);

  it('keeps the diagnostics panel vertically scrollable when inspector content overflows', async () => {
    const page = await browser.newPage({ viewport: { width: 1440, height: 760 } });

    await page.goto(`${baseUrl}/?a2uiInspector=profile`, {
      waitUntil: 'domcontentloaded',
    });
    await page.waitForSelector('text=A2UI Generation Profile Inspector');
    await page.getByText('A2UI messages', { exact: true }).click();

    const diagnosticsState = await page.evaluate(() => {
      const diagnostics = document.querySelector<HTMLElement>('.diagnostics');
      if (!diagnostics) {
        return null;
      }

      const overflowY = window.getComputedStyle(diagnostics).overflowY;
      const scrollable = diagnostics.scrollHeight > diagnostics.clientHeight;
      diagnostics.scrollTop = 160;

      return {
        overflowY,
        scrollable,
        scrollTop: diagnostics.scrollTop,
      };
    });

    expect(diagnosticsState).not.toBeNull();
    expect(diagnosticsState?.overflowY).toBe('auto');
    expect(diagnosticsState?.scrollable).toBe(true);
    expect((diagnosticsState?.scrollTop ?? 0) > 0).toBe(true);

    await page.close();
  }, 30000);

  it('lets the right-rail sections collapse and expand independently', async () => {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });

    await page.goto(`${baseUrl}/?a2uiInspector=profile&surface=issue-triage`, {
      waitUntil: 'domcontentloaded',
    });
    await page.waitForSelector('text=A2UI Generation Profile Inspector');
    await page.waitForSelector('text=Diagnostics');

    await page.locator('.action-log .panel-toggle').click();
    await page.locator('.diagnostics .panel-toggle').click();

    const collapsedState = await page.evaluate(() => ({
      actionExpanded: document.querySelector('.action-log .panel-toggle')?.getAttribute('aria-expanded'),
      diagnosticsExpanded: document.querySelector('.diagnostics .panel-toggle')?.getAttribute('aria-expanded'),
      actionBodyVisible: Boolean(document.querySelector('#action-log-panel-body')),
      diagnosticsBodyVisible: Boolean(document.querySelector('#diagnostics-panel-body')),
    }));

    expect(collapsedState.actionExpanded).toBe('false');
    expect(collapsedState.diagnosticsExpanded).toBe('false');
    expect(collapsedState.actionBodyVisible).toBe(false);
    expect(collapsedState.diagnosticsBodyVisible).toBe(false);

    await page.locator('.action-log .panel-toggle').click();
    await page.locator('.diagnostics .panel-toggle').click();

    const expandedState = await page.evaluate(() => ({
      actionExpanded: document.querySelector('.action-log .panel-toggle')?.getAttribute('aria-expanded'),
      diagnosticsExpanded: document.querySelector('.diagnostics .panel-toggle')?.getAttribute('aria-expanded'),
      actionBodyVisible: Boolean(document.querySelector('#action-log-panel-body')),
      diagnosticsBodyVisible: Boolean(document.querySelector('#diagnostics-panel-body')),
    }));

    expect(expandedState.actionExpanded).toBe('true');
    expect(expandedState.diagnosticsExpanded).toBe('true');
    expect(expandedState.actionBodyVisible).toBe(true);
    expect(expandedState.diagnosticsBodyVisible).toBe(true);

    await page.close();
  }, 30000);

  it('renders the candidate-review inspector surface with tabs and logs a candidate action', async () => {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });

    await page.goto(`${baseUrl}/?a2uiInspector=profile&surface=candidate-review`, {
      waitUntil: 'domcontentloaded',
    });
    await page.waitForSelector('text=A2UI Generation Profile Inspector');
    await page.waitForSelector('text=Senior Product Designer candidate review');
    await page.waitForSelector('text=Candidates');
    await page.waitForSelector('text=Maya Chen');
    await page.getByRole('button', { name: 'Advance candidate' }).click();
    await page.waitForFunction(() => document.body.innerText.includes('advance-candidate'));

    const candidateState = await page.evaluate(() => ({
      actionLogged: document.body.innerText.includes('advance-candidate'),
      validationPassed: document.body.innerText.includes('profile pass'),
      hasTabs: document.body.innerText.includes('Maya Chen') && document.body.innerText.includes('Jordan Reed'),
      hasModeSwitch: Boolean(document.querySelector('.mode-switch')),
    }));

    expect(candidateState.actionLogged).toBe(true);
    expect(candidateState.validationPassed).toBe(true);
    expect(candidateState.hasTabs).toBe(true);
    expect(candidateState.hasModeSwitch).toBe(false);

    await page.close();
  }, 30000);

  it('renders the issue-triage inspector surface with tabs and logs a triage action', async () => {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });

    await page.goto(`${baseUrl}/?a2uiInspector=profile&surface=issue-triage`, {
      waitUntil: 'domcontentloaded',
    });
    await page.waitForSelector('text=A2UI Generation Profile Inspector');
    await page.waitForSelector('text=Payments reliability issue triage');
    await page.waitForSelector('text=Issues');
    await page.waitForSelector('text=Checkout spinner never resolves after 3DS handoff');
    await page.getByRole('button', { name: 'Assign owner' }).click();
    await page.waitForFunction(() => document.body.innerText.includes('assign-owner'));

    const triageState = await page.evaluate(() => ({
      actionLogged: document.body.innerText.includes('assign-owner'),
      validationPassed: document.body.innerText.includes('profile pass'),
      hasTabs: document.body.innerText.includes('Checkout spinner never resolves after 3DS handoff'),
      hasModeSwitch: Boolean(document.querySelector('.mode-switch')),
      hasMarkdownHeadingMarkers: Array.from(
        document.querySelectorAll('.surface-frame .h1, .surface-frame .h2, .surface-frame .h3'),
      ).some((element) => /^#{1,6}\s/.test(element.textContent?.trim() ?? '')),
      hasMarkdownFallback: Boolean(document.querySelector('.surface-frame .no-markdown-renderer')),
    }));

    expect(triageState.actionLogged).toBe(true);
    expect(triageState.validationPassed).toBe(true);
    expect(triageState.hasTabs).toBe(true);
    expect(triageState.hasModeSwitch).toBe(false);
    expect(triageState.hasMarkdownHeadingMarkers).toBe(false);
    expect(triageState.hasMarkdownFallback).toBe(false);

    await page.close();
  }, 30000);

  it('renders each new workflow inspector surface with tabs, validation, and action logging', async () => {
    for (const scenario of [
      {
        surface: 'event-ops',
        title: 'Community health fair operations plan',
        section: 'Runbook',
        tab: 'Volunteer check-in and briefing',
        action: 'Assign shift',
        event: 'assign-shift',
      },
      {
        surface: 'lesson-plan',
        title: 'Ecosystem interactions lesson plan',
        section: 'Activities',
        tab: 'Photo observation warmup',
        action: 'Adapt difficulty',
        event: 'adapt-difficulty',
      },
      {
        surface: 'home-project',
        title: 'Weekend mudroom refresh plan',
        section: 'Project tasks',
        tab: 'Measure and mark the layout',
        action: 'Revise scope',
        event: 'revise-scope',
      },
    ]) {
      const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });

      await page.goto(`${baseUrl}/?a2uiInspector=profile&surface=${scenario.surface}`, {
        waitUntil: 'domcontentloaded',
      });
      await page.waitForSelector('text=A2UI Generation Profile Inspector');
      await page.waitForSelector(`text=${scenario.title}`);
      await page.waitForSelector(`text=${scenario.section}`);
      await page.waitForSelector(`text=${scenario.tab}`);
      await page.getByRole('button', { name: scenario.action }).click();
      await page.waitForFunction((eventName) => document.body.innerText.includes(eventName), scenario.event);

      const state = await page.evaluate((eventName) => ({
        actionLogged: document.body.innerText.includes(eventName),
        validationPassed: document.body.innerText.includes('profile pass'),
        hasTabs: Boolean(document.querySelector('.surface-frame [role="tablist"], .surface-frame button')),
        hasModeSwitch: Boolean(document.querySelector('.mode-switch')),
        hasMarkdownFallback: Boolean(document.querySelector('.surface-frame .no-markdown-renderer')),
      }), scenario.event);

      expect(state.actionLogged).toBe(true);
      expect(state.validationPassed).toBe(true);
      expect(state.hasTabs).toBe(true);
      expect(state.hasModeSwitch).toBe(false);
      expect(state.hasMarkdownFallback).toBe(false);

      await page.close();
    }
  }, 30000);

  it('keeps the legacy proof query as an inspector alias', async () => {
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 } });

    await page.goto(`${baseUrl}/?a2uiProof=constraints`, { waitUntil: 'domcontentloaded' });
    await page.waitForSelector('text=A2UI Generation Profile Inspector');

    const aliasState = await page.evaluate(() => ({
      hasInspector: document.body.innerText.includes('A2UI Generation Profile Inspector'),
      hasModeSwitch: Boolean(document.querySelector('.mode-switch')),
    }));

    expect(aliasState.hasInspector).toBe(true);
    expect(aliasState.hasModeSwitch).toBe(false);

    await page.close();
  }, 30000);
});
