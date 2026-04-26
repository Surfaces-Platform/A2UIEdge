import { describe, expect, it } from 'vitest';
import { exampleRestaurantProfileIntent } from '../shared/a2ui-generation-profiles/restaurant/examples';
import {
  buildA2uiContinuationCoherencePrompt,
  buildA2uiRepeatedEntityRepairPrompt,
  findA2uiContinuationCoherenceIssues,
} from '../shared/a2uiContinuationCoherence';
import {
  compileA2uiContinuationRecoverySurface,
  createA2uiContinuationRecoveryActionContext,
} from '../shared/a2uiContinuationRecovery';

describe('A2UI continuation coherence', () => {
  it('detects stale restaurant candidates after edited booking context changes cuisine', () => {
    const intent = {
      ...exampleRestaurantProfileIntent,
      cuisine: 'Japanese',
      restaurants: exampleRestaurantProfileIntent.restaurants.map((restaurant) => ({
        ...restaurant,
        cuisine: 'Italian',
      })),
    };

    const issues = findA2uiContinuationCoherenceIssues({
      experiment: 'restaurant',
      intent,
      actionContext: {
        booking: {
          cuisine: 'Japanese',
        },
      },
    });

    expect(issues).toEqual(expect.arrayContaining([
      expect.objectContaining({
        path: '/restaurants/0/cuisine',
        expected: 'Japanese',
        actual: 'Italian',
      }),
    ]));
  });

  it('detects repeated restaurant identities that were relabeled instead of regenerated', () => {
    const intent = {
      ...exampleRestaurantProfileIntent,
      cuisine: 'Japanese',
      restaurants: exampleRestaurantProfileIntent.restaurants.map((restaurant) => ({
        ...restaurant,
        cuisine: 'Japanese',
      })),
    };

    const issues = findA2uiContinuationCoherenceIssues({
      experiment: 'restaurant',
      intent,
      actionContext: {
        booking: {
          cuisine: 'Japanese',
        },
        restaurants: exampleRestaurantProfileIntent.restaurants.map((restaurant) => ({
          ...restaurant,
          cuisine: 'Italian',
        })),
      },
    });

    expect(issues).toEqual(expect.arrayContaining([
      expect.objectContaining({
        path: '/restaurants/0/id',
        expected: 'fresh repeated entity for Japanese',
      }),
      expect.objectContaining({
        path: '/restaurants/0/name',
        actual: exampleRestaurantProfileIntent.restaurants[0]?.name,
      }),
    ]));
  });

  it('builds a schema repair prompt that preserves action context as authoritative', () => {
    const issues = [{
      code: 'repeated_entity_context_mismatch' as const,
      path: '/restaurants/0/cuisine',
      expected: 'Japanese',
      actual: 'Italian',
      message: 'Restaurant candidate 1 is stale.',
    }];

    const prompt = buildA2uiContinuationCoherencePrompt({
      experiment: 'restaurant',
      originalPrompt: 'Continue after refine search.',
      intent: exampleRestaurantProfileIntent,
      actionContext: { booking: { cuisine: 'Japanese' } },
      issues,
      allowedActionIds: ['confirm-reservation', 'refine-search'],
    });

    expect(prompt).toContain('Repair restaurant continuation coherence.');
    expect(prompt).toContain('regenerate stale repeated entities');
    expect(prompt).toContain('"cuisine":"Japanese"');
    expect(prompt).toContain('confirm-reservation, refine-search');
  });

  it('detects generic repeated-entity conflicts across non-restaurant surfaces', () => {
    const cases = [
      {
        experiment: 'travel' as const,
        intent: { dailyPlans: [{ id: 'day-1', title: 'Old day' }] },
        actionContext: { days: [{ id: 'day-1', title: 'New day' }] },
        path: '/dailyPlans/day-1/title',
      },
      {
        experiment: 'candidate-review' as const,
        intent: { candidates: [{ id: 'candidate-1', recommendation: 'Hold' }] },
        actionContext: { candidates: [{ id: 'candidate-1', recommendation: 'Advance' }] },
        path: '/candidates/candidate-1/recommendation',
      },
      {
        experiment: 'issue-triage' as const,
        intent: { issues: [{ id: 'issue-1', priority: 'later' }] },
        actionContext: { issues: [{ id: 'issue-1', priority: 'now' }] },
        path: '/issues/issue-1/priority',
      },
      {
        experiment: 'event-ops' as const,
        intent: { runbookItems: [{ id: 'runbook-1', owner: 'Alex' }] },
        actionContext: { items: [{ id: 'runbook-1', owner: 'Jordan' }] },
        path: '/runbookItems/runbook-1/owner',
      },
      {
        experiment: 'lesson-plan' as const,
        intent: { activities: [{ id: 'activity-1', duration: '10 minutes' }] },
        actionContext: { items: [{ id: 'activity-1', duration: '15 minutes' }] },
        path: '/activities/activity-1/duration',
      },
      {
        experiment: 'home-project' as const,
        intent: { tasks: [{ id: 'task-1', room: 'kitchen' }] },
        actionContext: { items: [{ id: 'task-1', room: 'entryway' }] },
        path: '/tasks/task-1/room',
      },
    ];

    for (const testCase of cases) {
      expect(findA2uiContinuationCoherenceIssues(testCase)).toEqual(expect.arrayContaining([
        expect.objectContaining({ path: testCase.path }),
      ]));
    }
  });

  it('builds a narrow repeated-entity repair prompt', () => {
    const issues = [{
      code: 'repeated_entity_context_mismatch' as const,
      path: '/restaurants/0/cuisine',
      expected: 'Japanese',
      actual: 'Italian',
      message: 'Restaurant candidate 1 is stale.',
    }];

    const prompt = buildA2uiRepeatedEntityRepairPrompt({
      experiment: 'restaurant',
      intent: exampleRestaurantProfileIntent,
      actionContext: { booking: { cuisine: 'Japanese' } },
      issues,
      allowedActionIds: ['confirm-reservation', 'refine-search'],
    });

    expect(prompt).toContain('Repair only stale repeated entities');
    expect(prompt).toContain('Packet JSON');
    expect(prompt).toContain('"cuisine":"Japanese"');
  });

  it('compiles recovery without carrying stale repeated entities forward', () => {
    const issues = [{
      code: 'repeated_entity_context_mismatch' as const,
      path: '/restaurants/0/cuisine',
      expected: 'Japanese',
      actual: 'Italian',
      message: 'Restaurant candidate 1 is stale.',
    }];
    const actionContext = {
      booking: {
        partySize: '2',
        dateTime: 'Saturday at 7pm',
        cuisine: 'Japanese',
        location: 'near me',
      },
      restaurants: [{ id: 'old', cuisine: 'Italian', name: 'Old trattoria' }],
    };

    const recoveryActionContext = createA2uiContinuationRecoveryActionContext({
      experiment: 'restaurant',
      actionContext,
    });
    const messages = compileA2uiContinuationRecoverySurface({
      experiment: 'restaurant',
      actionContext,
      issues,
      allowedActionIds: ['confirm-reservation', 'refine-search'],
    });
    const serialized = JSON.stringify(messages);

    expect(recoveryActionContext).toEqual({
      booking: actionContext.booking,
      restaurants: [],
    });
    expect(serialized).toContain('Continuation could not regenerate options matching your edited fields');
    expect(serialized).toContain('Japanese');
    expect(serialized).not.toContain('Italian');
    expect(serialized).toContain('refine-search');
    expect(serialized).not.toContain('confirm-reservation');
  });
});
