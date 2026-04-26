import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  buildCodexExecArgs,
  generateCandidateReviewIntent,
  generateEventOpsIntent,
  generateHomeProjectIntent,
  generateIssueTriageIntent,
  generateLessonPlanIntent,
  generateTravelIntent,
} from '../server/lmStudio';
import { issueTriageGenerationProfile } from '../shared/a2ui-generation-profiles/issue-triage/examples';
import { candidateReviewPromptExample } from '../shared/candidateReviewPromptExample';
import { eventOpsPromptExample } from '../shared/eventOpsPromptExample';
import { homeProjectPromptExample } from '../shared/homeProjectPromptExample';
import { issueTriagePromptExample } from '../shared/issueTriagePromptExample';
import { lessonPlanPromptExample } from '../shared/lessonPlanPromptExample';
import { travelPromptExample } from '../shared/travelPromptExample';

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('LM Studio request shaping', () => {
  const lmStudioOptions = { llmProvider: 'lmstudio' as const };

  it('sends tighter travel guidance with few-shot example messages', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        choices: [
          {
            message: {
              content: JSON.stringify(travelPromptExample.intent),
            },
          },
        ],
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    await generateTravelIntent('Plan a 3-day weekend trip to Portland for two people.', lmStudioOptions);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    const body = JSON.parse(String(init.body)) as {
      messages: Array<{ role: string; content: string }>;
      response_format: { json_schema: { name: string } };
    };

    expect(body.response_format.json_schema.name).toBe('travel_ui_intent');
    expect(body.messages).toHaveLength(4);
    expect(body.messages[0]?.role).toBe('system');
    expect(body.messages[0]?.content).toContain('never action IDs');
    expect(body.messages[0]?.content).toContain('Do not claim any external travel booking');
    expect(body.messages[0]?.content).toContain('Save itinerary, Refine budget, and Swap activity');
    expect(body.messages[1]).toEqual({
      role: 'user',
      content: travelPromptExample.prompt,
    });
    expect(body.messages[2]).toEqual({
      role: 'assistant',
      content: JSON.stringify(travelPromptExample.intent),
    });
    expect(body.messages[3]?.role).toBe('user');
  });

  it('sends tighter candidate-review guidance with few-shot example messages', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        choices: [
          {
            message: {
              content: JSON.stringify(candidateReviewPromptExample.intent),
            },
          },
        ],
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    await generateCandidateReviewIntent('Review senior product design candidates for a growth role.', lmStudioOptions);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    const body = JSON.parse(String(init.body)) as {
      messages: Array<{ role: string; content: string }>;
      response_format: { json_schema: { name: string } };
    };

    expect(body.response_format.json_schema.name).toBe('candidate_review_ui_intent');
    expect(body.messages).toHaveLength(4);
    expect(body.messages[0]?.role).toBe('system');
    expect(body.messages[0]?.content).toContain('Do not repeat the same summary');
    expect(body.messages[0]?.content).toContain('Avoid vague filler');
    expect(body.messages[0]?.content).toContain('Never prefix JSON string values with #, ##, ###');
    expect(body.messages[1]).toEqual({
      role: 'user',
      content: candidateReviewPromptExample.prompt,
    });
    expect(body.messages[2]).toEqual({
      role: 'assistant',
      content: JSON.stringify(candidateReviewPromptExample.intent),
    });
    expect(body.messages[3]?.role).toBe('user');
  });

  it('sends tighter issue-triage guidance with few-shot example messages', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        choices: [
          {
            message: {
              content: JSON.stringify(issueTriagePromptExample.intent),
            },
          },
        ],
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    await generateIssueTriageIntent('Triage open payments bugs before the Friday release review.', lmStudioOptions);

    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
    const body = JSON.parse(String(init.body)) as {
      messages: Array<{ role: string; content: string }>;
      response_format: { json_schema: { name: string } };
    };

    expect(body.response_format.json_schema.name).toBe('issue_triage_ui_intent');
    expect(body.messages).toHaveLength(4);
    expect(body.messages[0]?.role).toBe('system');
    expect(body.messages[0]?.content).toContain('Do not repeat the same summary');
    expect(body.messages[0]?.content).toContain('Avoid vague filler');
    expect(body.messages[0]?.content).toContain('Never prefix JSON string values with #, ##, ###');
    expect(body.messages[1]).toEqual({
      role: 'user',
      content: issueTriagePromptExample.prompt,
    });
    expect(body.messages[2]).toEqual({
      role: 'assistant',
      content: JSON.stringify(issueTriagePromptExample.intent),
    });
    expect(body.messages[3]?.role).toBe('user');
  });

  it('adds compact AJKit profile and visual-rule guidance only when provided', async () => {
    const fetchMock = vi.fn().mockResolvedValue({
      ok: true,
      json: async () => ({
        choices: [
          {
            message: {
              content: JSON.stringify(issueTriagePromptExample.intent),
            },
          },
        ],
      }),
    });
    vi.stubGlobal('fetch', fetchMock);

    await generateIssueTriageIntent('Triage open payments bugs before the Friday release review.', {
      ...lmStudioOptions,
      generationProfile: issueTriageGenerationProfile,
    });

    const [, enabledInit] = fetchMock.mock.calls[0] as [string, RequestInit];
    const enabledBody = JSON.parse(String(enabledInit.body)) as {
      messages: Array<{ role: string; content: string }>;
    };

    expect(enabledBody.messages[0]?.content).toContain(
      'AJKit profile active: issue-triage.a2ui-generation-profile.v0_1',
    );
    expect(enabledBody.messages[0]?.content).toContain('Components=Column,Row,Card,Text,TextField,Button,Tabs');
    expect(enabledBody.messages[0]?.content).toContain('Actions=assign-owner, prioritize-fix, request-more-info');
    expect(enabledBody.messages[0]?.content).toContain('maxActions=3');
    expect(enabledBody.messages[0]?.content).toContain('Do not choose colors/classes/CSS/skins');
    expect(enabledBody.messages[0]?.content).toContain('AJKit resolves experience after intent validation');

    fetchMock.mockClear();
    await generateIssueTriageIntent('Triage open payments bugs before the Friday release review.', lmStudioOptions);

    const [, disabledInit] = fetchMock.mock.calls[0] as [string, RequestInit];
    const disabledBody = JSON.parse(String(disabledInit.body)) as {
      messages: Array<{ role: string; content: string }>;
    };

    expect(disabledBody.messages[0]?.content).not.toContain('AJKit profile active');
    expect(disabledBody.messages[0]?.content).not.toContain('Components=Column');
  });

  it('shapes LM Studio requests for the three workflow proof surfaces', async () => {
    for (const scenario of [
      {
        generate: generateEventOpsIntent,
        prompt: 'Coordinate the event runbook.',
        example: eventOpsPromptExample,
        schemaName: 'event_ops_ui_intent',
        guidance: 'real shift assignment',
      },
      {
        generate: generateLessonPlanIntent,
        prompt: 'Create an accessible lesson plan.',
        example: lessonPlanPromptExample,
        schemaName: 'lesson_plan_ui_intent',
        guidance: 'real grading',
      },
      {
        generate: generateHomeProjectIntent,
        prompt: 'Plan a weekend mudroom project.',
        example: homeProjectPromptExample,
        schemaName: 'home_project_ui_intent',
        guidance: 'real purchasing',
      },
    ]) {
      const fetchMock = vi.fn().mockResolvedValue({
        ok: true,
        json: async () => ({
          choices: [
            {
              message: {
                content: JSON.stringify(scenario.example.intent),
              },
            },
          ],
        }),
      });
      vi.stubGlobal('fetch', fetchMock);

      await scenario.generate(scenario.prompt, lmStudioOptions);

      const [, init] = fetchMock.mock.calls[0] as [string, RequestInit];
      const body = JSON.parse(String(init.body)) as {
        messages: Array<{ role: string; content: string }>;
        response_format: { json_schema: { name: string } };
      };

      expect(body.response_format.json_schema.name).toBe(scenario.schemaName);
      expect(body.messages).toHaveLength(4);
      expect(body.messages[0]?.content).toContain(scenario.guidance);
      expect(body.messages[1]).toEqual({ role: 'user', content: scenario.example.prompt });
      expect(body.messages[2]).toEqual({ role: 'assistant', content: JSON.stringify(scenario.example.intent) });

      vi.unstubAllGlobals();
    }
  });
});

describe('Codex CLI request shaping', () => {
  it('uses the selected model and reasoning effort in isolated exec args', () => {
    const args = buildCodexExecArgs({
      model: 'gpt-5.5',
      reasoningEffort: 'xhigh',
      schemaPath: '/tmp/schema.json',
      outputPath: '/tmp/output.json',
      cwd: '/tmp/a2ui-codex',
    });

    expect(args).toEqual(expect.arrayContaining([
      'exec',
      '--ephemeral',
      '--skip-git-repo-check',
      '--ignore-rules',
      '--sandbox',
      'read-only',
      '-m',
      'gpt-5.5',
      '-c',
      'model_reasoning_effort="xhigh"',
      '--output-schema',
      '/tmp/schema.json',
      '--output-last-message',
      '/tmp/output.json',
    ]));
  });
});
