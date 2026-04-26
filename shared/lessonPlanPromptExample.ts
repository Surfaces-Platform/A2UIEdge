import type { LessonPlanUiIntent } from './lessonPlanIntent';

export const lessonPlanPromptExample = {
  prompt:
    'Create a 50-minute middle school science lesson on ecosystems for mixed reading levels. Include materials, accessibility supports, and assessment.',
  intent: {
    title: 'Ecosystem interactions lesson plan',
    summary: 'A 50-minute science lesson that helps mixed-reading-level learners explain ecosystem relationships.',
    classContext: {
      subject: 'Science',
      gradeBand: 'Grade 7',
      duration: '50 minutes',
      learnerNeeds: 'Mixed reading levels, two English learners, and one student who benefits from reduced writing load',
      learningGoal: 'Students explain how organisms interact in a local ecosystem using evidence from a simple model.',
    },
    successCriteria: [
      'Students identify at least three organism roles in an ecosystem',
      'Students explain one cause-and-effect relationship using evidence',
      'Students can choose a verbal, written, or diagram response path',
      'The lesson includes visible checks for understanding before independent work',
    ],
    activities: [
      {
        id: 'photo-observation',
        title: 'Photo observation warmup',
        mode: 'warmup',
        duration: '7 minutes',
        summary: 'Students inspect a local pond image and name visible living and nonliving elements.',
        materials: ['Projected pond ecosystem photo', 'Observation sentence stems'],
        accessibilitySupports: ['Allow oral observations', 'Provide vocabulary card with icons'],
        assessmentSignal: 'Listen for organism and habitat vocabulary before moving to the model.',
        teacherMove: 'Prompt students to connect one organism to a resource it needs.',
        studentOutcome: 'Students generate shared vocabulary for the ecosystem model.',
      },
      {
        id: 'food-web-model',
        title: 'Build a food web model',
        mode: 'practice',
        duration: '25 minutes',
        summary: 'Small groups arrange organism cards and draw arrows to show energy transfer.',
        materials: ['Organism cards', 'Arrow strips', 'Group recording sheet'],
        accessibilitySupports: ['Use picture-supported organism cards', 'Assign a materials manager to reduce writing demand'],
        assessmentSignal: 'Check whether arrows point from food source to consumer and ask students to justify one link.',
        teacherMove: 'Circulate with a misconception checklist and ask evidence questions.',
        studentOutcome: 'Students build and revise a model of organism interactions.',
      },
      {
        id: 'exit-explanation',
        title: 'Exit explanation',
        mode: 'assessment',
        duration: '10 minutes',
        summary: 'Students explain what happens if one organism decreases and cite evidence from the model.',
        materials: ['Exit prompt', 'Choice board for response mode'],
        accessibilitySupports: ['Offer diagram, oral, or three-sentence response options', 'Provide cause-and-effect stems'],
        assessmentSignal: 'Collect explanations that include organism, change, effect, and evidence.',
        teacherMove: 'Name two strong evidence moves before students submit.',
        studentOutcome: 'Students demonstrate cause-and-effect reasoning from the model.',
      },
    ],
    primaryActions: [
      { id: 'adapt-difficulty', label: 'Adapt difficulty' },
      { id: 'create-materials', label: 'Create materials' },
      { id: 'plan-assessment', label: 'Plan assessment' },
    ],
  } satisfies LessonPlanUiIntent,
};
