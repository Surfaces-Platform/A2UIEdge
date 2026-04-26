import { describe, expect, it } from 'vitest';
import {
  CandidateReviewUiIntentSchema,
  parseCandidateReviewUiIntent,
} from '../shared/candidateReviewIntent';
import { exampleCandidateReviewProfileIntent } from '../shared/a2ui-generation-profiles/candidate-review/examples';

describe('CandidateReviewUiIntent', () => {
  it('accepts the profile example intent', () => {
    expect(parseCandidateReviewUiIntent(exampleCandidateReviewProfileIntent)).toEqual(
      exampleCandidateReviewProfileIntent,
    );
  });

  it('rejects unknown action ids and out-of-budget candidates', () => {
    expect(() =>
      CandidateReviewUiIntentSchema.parse({
        ...exampleCandidateReviewProfileIntent,
        candidates: [...exampleCandidateReviewProfileIntent.candidates, ...exampleCandidateReviewProfileIntent.candidates],
      }),
    ).toThrow();

    expect(() =>
      CandidateReviewUiIntentSchema.parse({
        ...exampleCandidateReviewProfileIntent,
        primaryActions: [{ id: 'send-offer', label: 'Send offer' }],
      }),
    ).toThrow();
  });
});
