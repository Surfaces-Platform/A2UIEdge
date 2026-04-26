import { describe, expect, it } from 'vitest';
import { exampleCandidateReviewProfileIntent } from '../shared/a2ui-generation-profiles/candidate-review/examples';
import { exampleEventOpsProfileIntent } from '../shared/a2ui-generation-profiles/event-ops/examples';
import { exampleHomeProjectProfileIntent } from '../shared/a2ui-generation-profiles/home-project/examples';
import { exampleIssueTriageProfileIntent } from '../shared/a2ui-generation-profiles/issue-triage/examples';
import { exampleLessonPlanProfileIntent } from '../shared/a2ui-generation-profiles/lesson-plan/examples';
import { exampleRestaurantProfileIntent } from '../shared/a2ui-generation-profiles/restaurant/examples';
import { exampleTravelProfileIntent } from '../shared/a2ui-generation-profiles/travel/examples';
import { extractA2uiVisualSignals } from '../shared/a2uiVisualSignals';

describe('extractA2uiVisualSignals', () => {
  it('extracts restaurant affinity and prompt tone without choosing styles', () => {
    const signals = extractA2uiVisualSignals({
      surface: 'restaurant',
      prompt: 'Find a warm, welcoming Italian dinner.',
      intent: exampleRestaurantProfileIntent,
    });

    expect(signals).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ type: 'tone', value: 'warm', source: { kind: 'prompt' } }),
        expect.objectContaining({ type: 'affinity', value: expect.stringContaining('cuisine:') }),
      ]),
    );
  });

  it('extracts travel tone and destination affinity', () => {
    const signals = extractA2uiVisualSignals({
      surface: 'travel',
      prompt: 'Make this calm and focused.',
      intent: exampleTravelProfileIntent,
    });

    expect(signals).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ type: 'tone', value: 'cool' }),
        expect.objectContaining({ type: 'affinity', source: { kind: 'intent', path: '/destination' } }),
      ]),
    );
  });

  it('extracts candidate-review role affinity', () => {
    const signals = extractA2uiVisualSignals({
      surface: 'candidate-review',
      prompt: 'Review the hiring slate.',
      intent: exampleCandidateReviewProfileIntent,
    });

    expect(signals).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ type: 'affinity', source: { kind: 'intent', path: '/role/team' } }),
      ]),
    );
  });

  it('keeps risk-heavy issue-triage language as environment instead of urgency', () => {
    const signals = extractA2uiVisualSignals({
      surface: 'issue-triage',
      prompt: 'Triage the highest-risk blockers before release cut.',
      intent: exampleIssueTriageProfileIntent,
    });

    expect(signals).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ type: 'environment', source: { kind: 'intent', path: '/issues/*/severity' } }),
      ]),
    );
    expect(signals.some((signal) => signal.type === 'urgency')).toBe(false);
  });

  it('extracts urgency only from explicit emergency or live-incident language', () => {
    const signals = extractA2uiVisualSignals({
      surface: 'issue-triage',
      prompt: 'Coordinate an active incident response for a checkout outage right now.',
      intent: exampleIssueTriageProfileIntent,
    });

    expect(signals).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ type: 'urgency', value: 'live incident or emergency', source: { kind: 'prompt' } }),
      ]),
    );
  });

  it('extracts event-ops environment and runbook risk as environment', () => {
    const signals = extractA2uiVisualSignals({
      surface: 'event-ops',
      prompt: 'Coordinate a high-risk event runbook.',
      intent: exampleEventOpsProfileIntent,
    });

    expect(signals).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ type: 'environment', source: { kind: 'intent', path: '/event/venue' } }),
        expect.objectContaining({ type: 'environment', source: { kind: 'intent', path: '/runbookItems/*/riskLevel' } }),
      ]),
    );
  });

  it('extracts lesson-plan accessibility and learning affinity', () => {
    const signals = extractA2uiVisualSignals({
      surface: 'lesson-plan',
      prompt: 'Create a calm lesson for mixed reading levels.',
      intent: exampleLessonPlanProfileIntent,
    });

    expect(signals).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ type: 'tone', value: 'cool' }),
        expect.objectContaining({ type: 'accessibility', source: { kind: 'intent', path: '/classContext/learnerNeeds' } }),
        expect.objectContaining({ type: 'affinity', source: { kind: 'intent', path: '/classContext/subject' } }),
      ]),
    );
  });

  it('extracts home-project environment and priority as planning context', () => {
    const signals = extractA2uiVisualSignals({
      surface: 'home-project',
      prompt: 'Make this weekend project focused and low risk.',
      intent: exampleHomeProjectProfileIntent,
    });

    expect(signals).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ type: 'environment', source: { kind: 'intent', path: '/project/weekendWindow' } }),
        expect.objectContaining({ type: 'affinity', source: { kind: 'intent', path: '/project/space' } }),
        expect.objectContaining({ type: 'environment', source: { kind: 'intent', path: '/tasks/*/priority' } }),
      ]),
    );
  });

  it('extracts generic action context facts without choosing visual meaning', () => {
    const signals = extractA2uiVisualSignals({
      surface: 'restaurant',
      prompt: 'Refine the search.',
      intent: exampleRestaurantProfileIntent,
      actionContext: {
        booking: {
          cuisine: 'Japanese',
          location: 'near the user',
        },
      },
    });

    expect(signals).toEqual(
      expect.arrayContaining([
        expect.objectContaining({
          type: 'affinity',
          value: 'context:Japanese',
          source: { kind: 'action', path: '/booking/cuisine' },
        }),
        expect.objectContaining({
          type: 'affinity',
          value: 'context:near the user',
          source: { kind: 'action', path: '/booking/location' },
        }),
      ]),
    );
  });
});
