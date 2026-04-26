import { describe, expect, it } from 'vitest';
import {
  IssueTriageUiIntentSchema,
  parseIssueTriageUiIntent,
} from '../shared/issueTriageIntent';
import { exampleIssueTriageProfileIntent } from '../shared/a2ui-generation-profiles/issue-triage/examples';

describe('IssueTriageUiIntent', () => {
  it('accepts the profile example intent', () => {
    expect(parseIssueTriageUiIntent(exampleIssueTriageProfileIntent)).toEqual(
      exampleIssueTriageProfileIntent,
    );
  });

  it('rejects unknown action ids and out-of-budget issue counts', () => {
    expect(() =>
      IssueTriageUiIntentSchema.parse({
        ...exampleIssueTriageProfileIntent,
        issues: [
          ...exampleIssueTriageProfileIntent.issues,
          ...exampleIssueTriageProfileIntent.issues,
        ],
      }),
    ).toThrow();

    expect(() =>
      IssueTriageUiIntentSchema.parse({
        ...exampleIssueTriageProfileIntent,
        primaryActions: [{ id: 'close-ticket', label: 'Close ticket' }],
      }),
    ).toThrow();
  });
});
