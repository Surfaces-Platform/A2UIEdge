import type { CandidateReviewUiIntent } from './candidateReviewIntent';

export const candidateReviewPromptExample = {
  prompt:
    'Review three senior product design candidates for a growth team role focused on onboarding and monetization. Show differentiated strengths, concerns, recommendations, and interview focus.',
  intent: {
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
        summary: 'Strong systems thinker with direct onboarding and experimentation experience.',
        strengths: [
          'Owns complex cross-functional work',
          'High-quality portfolio narratives with metrics',
          'Comfortable iterating on growth funnels',
        ],
        concerns: ['Limited marketplace experience'],
        recommendation: 'Advance to panel because her onboarding and experimentation experience maps directly to the role.',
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
        recommendation: 'Request more signal before panel because the systems depth is strong but growth evidence is thinner.',
        interviewFocus: ['Ask for concrete growth outcomes', 'Pressure test consumer visual craft'],
      },
      {
        id: 'leila-morris',
        name: 'Leila Morris',
        currentRole: 'Senior Product Designer at Northline',
        experience: '7 years in ecommerce and mobile product design',
        summary: 'Balanced product craft and growth experimentation background with strong execution detail.',
        strengths: ['Strong mobile execution', 'Good storytelling in critique', 'Evidence of measurable launches'],
        concerns: ['Less management experience'],
        recommendation: 'Advance to panel because the execution quality and experimentation experience fit the current scope.',
        interviewFocus: ['Explore systems maturity', 'Assess prioritization under ambiguity'],
      },
    ],
    primaryActions: [
      { id: 'advance-candidate', label: 'Advance candidate' },
      { id: 'schedule-panel', label: 'Schedule panel' },
      { id: 'request-more-signal', label: 'Request more signal' },
    ],
  } satisfies CandidateReviewUiIntent,
};
