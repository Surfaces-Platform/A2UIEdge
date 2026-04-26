import { describe, expect, it } from 'vitest';
import { buildActionContinuationPrompt } from '../src/actionContinuation';

describe('buildActionContinuationPrompt', () => {
  it('includes the clicked action, current intent, original prompt, and resolved context', () => {
    const prompt = buildActionContinuationPrompt({
      surfaceLabel: 'Issue Triage',
      experiment: 'issue-triage',
      originalPrompt: 'Triage checkout bugs before the release.',
      currentIntent: {
        title: 'Payments reliability issue triage',
        issues: [{ id: 'checkout-spinner', severity: 'P0' }],
      },
      action: {
        name: 'assign-owner',
        sourceComponentId: 'issue-action-assign-owner',
        surfaceId: 'issue-triage',
        context: {
          triage: { team: 'Payments Platform' },
          issues: [{ id: 'checkout-spinner', title: 'Checkout spinner never resolves' }],
        },
      },
    });

    expect(prompt).toContain('Continue Issue Triage after client action "assign-owner".');
    expect(prompt).toContain('Surface: issue-triage; source: issue-action-assign-owner; a2ui: issue-triage.');
    expect(prompt).toContain('Allowed actions: assign-owner, prioritize-fix, request-more-info.');
    expect(prompt).toContain('Original request: Triage checkout bugs before the release.');
    expect(prompt).toContain('"title":"Payments reliability issue triage"');
    expect(prompt).toContain('"severity":"P0"');
    expect(prompt).toContain('actionContext is authoritative over prompt/currentIntent');
    expect(prompt).toContain('regenerate fresh ids/names/details');
    expect(prompt).toContain('do not relabel old entities');
    expect(prompt).toContain('"team":"Payments Platform"');
    expect(prompt).toContain('"Checkout spinner never resolves"');
  });

  it('preserves same-schema continuation and no-external-side-effects instructions', () => {
    const prompt = buildActionContinuationPrompt({
      surfaceLabel: 'Restaurant',
      experiment: 'restaurant',
      originalPrompt: 'Book a table for two.',
      currentIntent: { title: 'Restaurant Booking Intent' },
      action: {
        name: 'confirm-reservation',
        sourceComponentId: 'action-confirm-reservation',
        context: undefined,
      },
    });

    expect(prompt).toContain('Return only complete schema-valid JSON for the same product surface.');
    expect(prompt).toContain('Use only allowed action IDs');
    expect(prompt).toContain('do not claim external side effects happened');
    expect(prompt).toContain('Plain JSON string values only; no Markdown.');
    expect(prompt).toContain('"actionContext":{}');
  });
});
