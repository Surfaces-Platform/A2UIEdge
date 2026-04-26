import { compileIssueTriageIntentToA2ui } from '../../issueTriageA2uiCompiler';
import type { IssueTriageUiIntent } from '../../issueTriageIntent';
import profileFixture from './profile.fixture.json';
import type { IssueTriageA2uiGenerationProfile } from '../core/types';
import {
  validateIssueTriageIntentAgainstProfile,
  validateIssueTriageMessagesAgainstProfile,
} from './validate';

export const issueTriageGenerationProfile = profileFixture as IssueTriageA2uiGenerationProfile;

export const exampleIssueTriageProfileIntent: IssueTriageUiIntent = {
  title: 'Payments reliability issue triage',
  summary: 'Review the highest-risk open payment and checkout bugs before the Friday release candidate.',
  triage: {
    team: 'Payments Platform',
    sprint: 'Sprint 18',
    releaseWindow: 'Friday release candidate',
    triageGoal: 'Decide which issues must be fixed now, who should own them, and what needs more evidence.',
  },
  triageCriteria: [
    'Prioritize issues with direct checkout or revenue risk',
    'Favor bugs with reliable repro steps and recent evidence',
    'Identify issues that can block the release candidate',
    'Push unclear bugs toward more evidence instead of speculative fixes',
  ],
  issues: [
    {
      id: 'checkout-spinner-hang',
      title: 'Checkout spinner never resolves after 3DS handoff',
      severity: 'critical',
      area: 'Web checkout',
      customerImpact: 'Users abandon checkout after authentication and never see confirmation.',
      summary: 'The checkout surface stays in a loading state after returning from 3DS in Safari.',
      reproSteps: [
        'Open checkout in Safari on macOS',
        'Use a test card that triggers 3DS',
        'Complete the bank challenge and return to the app',
      ],
      evidence: [
        'Sentry shows a spike in stalled checkout sessions after 3DS callback',
        'Support tickets reference charges appearing without an order confirmation page',
      ],
      recommendation: 'Prioritize a fix before release because this blocks payment completion on a core path.',
      ownerSuggestion: 'Assign to the checkout frontend engineer with auth callback support from platform.',
    },
    {
      id: 'duplicate-receipt-emails',
      title: 'Receipt email job can send duplicates after payment retries',
      severity: 'high',
      area: 'Email jobs',
      customerImpact: 'Users receive confusing duplicate receipts and open support tickets.',
      summary: 'Retry handling can enqueue the same receipt email more than once when the worker restarts mid-send.',
      reproSteps: [
        'Trigger a successful payment in staging',
        'Restart the mail worker during the send window',
        'Inspect the outbound job table for duplicate receipt jobs',
      ],
      evidence: [
        'Job logs show the same payment ID processed twice after worker restart',
        'Support tagged 14 duplicate receipt complaints in the last 48 hours',
      ],
      recommendation: 'Fix in the current sprint, but it does not need to block the release candidate.',
      ownerSuggestion: 'Assign to the notifications backend owner with review from payments operations.',
    },
    {
      id: 'tax-preview-mismatch',
      title: 'Cart tax preview can differ from final charge in specific states',
      severity: 'medium',
      area: 'Pricing service',
      customerImpact: 'Users see a higher final charge than the cart preview and lose trust.',
      summary: 'Tax preview and final authorization use different rounding paths for a subset of state rules.',
      reproSteps: [
        'Create a cart with taxable and non-taxable items',
        'Set shipping address to a state with mixed local tax rules',
        'Compare cart preview tax against final authorization response',
      ],
      evidence: [
        'QA reproduced a 1-2 cent mismatch in three staging scenarios',
        'Logs show pricing preview and authorization calls using different rule versions',
      ],
      recommendation: 'Request more evidence on prevalence, then schedule a targeted fix if the mismatch reaches production scale.',
      ownerSuggestion: 'Assign initial investigation to the pricing engineer on-call.',
    }
  ],
  primaryActions: [
    { id: 'assign-owner', label: 'Assign owner' },
    { id: 'prioritize-fix', label: 'Prioritize fix' },
    { id: 'request-more-info', label: 'Request more info' }
  ]
};

export const exampleIssueTriageProfileMessages = compileIssueTriageIntentToA2ui(
  exampleIssueTriageProfileIntent,
  { visualRules: issueTriageGenerationProfile.visual_rules },
);

export const exampleIssueTriageProfileValidation = {
  intent: validateIssueTriageIntentAgainstProfile(
    exampleIssueTriageProfileIntent,
    issueTriageGenerationProfile,
  ),
  messages: validateIssueTriageMessagesAgainstProfile(
    exampleIssueTriageProfileMessages,
    issueTriageGenerationProfile,
  ),
};
