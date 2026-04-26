import { compileCandidateReviewIntentToA2ui } from '../../candidateReviewA2uiCompiler';
import type { CandidateReviewUiIntent } from '../../candidateReviewIntent';
import profileFixture from './profile.fixture.json';
import type { CandidateReviewA2uiGenerationProfile } from '../core/types';
import {
  validateCandidateReviewIntentAgainstProfile,
  validateCandidateReviewMessagesAgainstProfile,
} from './validate';

export const candidateReviewGenerationProfile = profileFixture as CandidateReviewA2uiGenerationProfile;

export const exampleCandidateReviewProfileIntent: CandidateReviewUiIntent = {
  title: 'Senior Product Designer candidate review',
  role: {
    title: 'Senior Product Designer',
    team: 'Growth',
    level: 'Senior',
    location: 'San Francisco or remote',
    hiringGoal: 'Close a systems-minded designer who can lead onboarding and monetization work.',
  },
  reviewCriteria: [
    'Strong systems thinking across growth flows',
    'Can lead ambiguous cross-functional work',
    'Evidence of shipping polished end-to-end product changes',
    'Clear communication with PM and engineering partners',
  ],
  candidates: [
    {
      id: 'maya-chen',
      name: 'Maya Chen',
      currentRole: 'Lead Product Designer at Atlas',
      experience: '8 years in B2B and consumer product design',
      summary: 'Strong systems thinker with clear onboarding and experimentation experience.',
      strengths: [
        'Owns complex cross-functional work',
        'High-quality portfolio narratives',
        'Comfortable with metrics-led product iteration',
      ],
      concerns: ['Limited marketplace experience'],
      recommendation: 'Advance to panel. Strong match for onboarding and monetization work.',
      interviewFocus: ['Probe collaboration with engineering', 'Review depth of experimentation process'],
    },
    {
      id: 'jordan-reed',
      name: 'Jordan Reed',
      currentRole: 'Staff Designer at Beacon',
      experience: '10 years across fintech and internal tooling',
      summary: 'Experienced design operator with strong systems and stakeholder management skills.',
      strengths: ['Scales design systems well', 'Strong executive communication', 'Deep workflow design experience'],
      concerns: ['Portfolio is lighter on consumer polish', 'Needs stronger growth-case examples'],
      recommendation: 'Request more signal before panel.',
      interviewFocus: ['Ask for growth outcomes', 'Pressure test visual craft in consumer contexts'],
    },
    {
      id: 'leila-morris',
      name: 'Leila Morris',
      currentRole: 'Senior Product Designer at Northline',
      experience: '7 years in ecommerce and mobile product design',
      summary: 'Balanced product craft and growth experimentation background with strong execution detail.',
      strengths: ['Strong mobile execution', 'Good storytelling in critique', 'Evidence of measurable launches'],
      concerns: ['Less management experience'],
      recommendation: 'Advance to panel. Good fit for current scope and delivery needs.',
      interviewFocus: ['Explore systems maturity', 'Assess prioritization under ambiguity'],
    },
  ],
  primaryActions: [
    { id: 'advance-candidate', label: 'Advance candidate' },
    { id: 'schedule-panel', label: 'Schedule panel' },
    { id: 'request-more-signal', label: 'Request more signal' },
  ],
};

export const exampleCandidateReviewProfileMessages = compileCandidateReviewIntentToA2ui(
  exampleCandidateReviewProfileIntent,
  { visualRules: candidateReviewGenerationProfile.visual_rules },
);

export const exampleCandidateReviewProfileValidation = {
  intent: validateCandidateReviewIntentAgainstProfile(
    exampleCandidateReviewProfileIntent,
    candidateReviewGenerationProfile,
  ),
  messages: validateCandidateReviewMessagesAgainstProfile(
    exampleCandidateReviewProfileMessages,
    candidateReviewGenerationProfile,
  ),
};
