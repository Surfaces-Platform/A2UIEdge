import type { HomeProjectUiIntent } from './homeProjectIntent';

export const homeProjectPromptExample = {
  prompt:
    'Plan a weekend mudroom refresh for a small entryway under $450. Include materials, sequencing, risks, and what to schedule.',
  intent: {
    title: 'Weekend mudroom refresh plan',
    summary: 'A practical two-day plan to make a small entryway more useful without claiming purchases or contractor bookings.',
    project: {
      space: 'Small entryway mudroom',
      weekendWindow: 'Saturday morning through Sunday afternoon',
      budget: '$450',
      skillLevel: 'Beginner to intermediate DIY',
      objective: 'Add storage, protect the wall, and create a durable shoe drop zone.',
    },
    planningCriteria: [
      'Keep work inside a realistic weekend scope',
      'Prioritize reversible or low-risk changes before drilling',
      'Separate shopping list decisions from actual purchasing',
      'Call out safety, measuring, and drying-time risks clearly',
    ],
    tasks: [
      {
        id: 'measure-and-layout',
        title: 'Measure and mark the layout',
        phase: 'Planning',
        priority: 'critical',
        estimatedTime: '45 minutes',
        summary: 'Confirm wall width, stud locations, bench clearance, and hook spacing before buying or installing anything.',
        materials: ['Tape measure', 'Painter tape', 'Stud finder', 'Pencil'],
        risks: ['Hooks may miss studs if spacing is guessed', 'Bench depth may block the door swing'],
        nextStep: 'Mark a taped layout and photograph it before committing to materials.',
        ownerSuggestion: 'Homeowner handles measuring and asks a second person to confirm door clearance.',
      },
      {
        id: 'wall-protection',
        title: 'Install wall protection',
        phase: 'Build',
        priority: 'high',
        estimatedTime: '3 hours plus drying time',
        summary: 'Add a wipeable wall panel or painted beadboard zone behind shoes and bags.',
        materials: ['Beadboard panel or wall panel', 'Construction adhesive', 'Trim pieces', 'Paintable caulk'],
        risks: ['Adhesive cure time may push painting into Sunday', 'Uneven trim cuts can make the panel look unfinished'],
        nextStep: 'Dry-fit the panel first and keep painting as a separate step if curing runs long.',
        ownerSuggestion: 'One person cuts and dry-fits while another prepares the wall surface.',
      },
      {
        id: 'hooks-and-shoe-zone',
        title: 'Add hooks and shoe zone',
        phase: 'Finish',
        priority: 'medium',
        estimatedTime: '2 hours',
        summary: 'Mount hooks into studs or anchors and define a washable shoe landing area.',
        materials: ['Wall hooks', 'Appropriate anchors', 'Boot tray or washable mat', 'Level'],
        risks: ['Overloaded hooks can pull out of drywall', 'Mat size may not match the taped footprint'],
        nextStep: 'Install the center hook first, verify height, then mount remaining hooks level.',
        ownerSuggestion: 'Installer mounts hooks; helper checks height with the most-used coats and bags.',
      },
    ],
    primaryActions: [
      { id: 'revise-scope', label: 'Revise scope' },
      { id: 'build-materials-list', label: 'Build materials list' },
      { id: 'schedule-steps', label: 'Schedule steps' },
    ],
  } satisfies HomeProjectUiIntent,
};
