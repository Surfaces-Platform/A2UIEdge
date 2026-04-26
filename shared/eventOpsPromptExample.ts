import type { EventOpsUiIntent } from './eventOpsIntent';

export const eventOpsPromptExample = {
  prompt:
    'Coordinate a Saturday community health fair in a school gym. Make staffing, run-of-show, day-of risks, and adjustment actions clear.',
  intent: {
    title: 'Community health fair operations plan',
    summary: 'Coordinate the Saturday health fair so staffing, room flow, and day-of risk handling stay visible.',
    event: {
      name: 'Community health fair',
      venue: 'Lincoln Middle School gym',
      dateWindow: 'Saturday, 8 AM to 2 PM',
      audience: '120 neighborhood attendees and 18 volunteers',
      operatingGoal: 'Keep check-in, screening stations, and volunteer coverage steady without claiming real scheduling changes.',
    },
    readinessCriteria: [
      'Every station has an assigned lead and backup volunteer',
      'High-traffic moments have clear crowd-flow decisions',
      'Risks have visible day-of adjustment paths',
      'No action claims a real shift, message, or venue update has happened',
    ],
    runbookItems: [
      {
        id: 'volunteer-check-in',
        title: 'Volunteer check-in and briefing',
        phase: 'Setup',
        owner: 'Volunteer coordinator',
        riskLevel: 'medium',
        timing: '8:00 AM',
        summary: 'Brief station leads, confirm backup coverage, and make late arrivals visible before doors open.',
        dependencies: ['Printed station assignments', 'Backup volunteer list', 'Radio or group chat access'],
        risks: ['Two volunteers may arrive after doors open', 'Station leads may miss the safety briefing'],
        dayOfAdjustment: 'Move one floating volunteer to check-in until late arrivals are confirmed.',
      },
      {
        id: 'screening-station-flow',
        title: 'Screening station flow',
        phase: 'Live event',
        owner: 'Clinic liaison',
        riskLevel: 'high',
        timing: '10:00 AM peak window',
        summary: 'Keep intake, screening, and counseling queues balanced during the expected attendance spike.',
        dependencies: ['Queue markers', 'Station capacity board', 'Clinic lead availability'],
        risks: ['Intake line may block gym entrance', 'Screening station may run out of consent forms'],
        dayOfAdjustment: 'Split intake into two lanes and redirect one table to consent-form prep if the entrance backs up.',
      },
      {
        id: 'closeout-handoff',
        title: 'Closeout and supplies handoff',
        phase: 'Closeout',
        owner: 'Operations lead',
        riskLevel: 'low',
        timing: '1:30 PM',
        summary: 'Collect supplies, incident notes, and leftover forms before volunteers leave.',
        dependencies: ['Supply bins', 'Incident note template', 'Venue walkthrough checklist'],
        risks: ['Leftover forms may contain sensitive information', 'Venue reset may be rushed'],
        dayOfAdjustment: 'Assign the operations lead to secure forms first, then release volunteers by station after reset.',
      },
    ],
    primaryActions: [
      { id: 'assign-shift', label: 'Assign shift' },
      { id: 'adjust-runbook', label: 'Adjust runbook' },
      { id: 'flag-event-risk', label: 'Flag event risk' },
    ],
  } satisfies EventOpsUiIntent,
};
