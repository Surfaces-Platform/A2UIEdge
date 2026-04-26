import type { TravelUiIntent } from './travelIntent';

export const travelPromptExample = {
  prompt:
    'Plan a 3-day weekend trip to Portland for two people, relaxed pace, good food and walkable neighborhoods, budget around $900.',
  intent: {
    title: 'Portland weekend itinerary',
    summary:
      'A model-only three-day Portland plan for two travelers, organized around walkable neighborhoods, food, and flexible outdoor time.',
    destination: 'Portland',
    dates: '3-day weekend',
    travelers: 2,
    budget: 'Around $900',
    pace: 'Relaxed',
    lodging: {
      area: 'Pearl District or Northwest Portland',
      rationale: 'Both areas keep restaurants, transit, and central walking routes close without implying a real booking.',
    },
    dailyPlans: [
      {
        id: 'day-one',
        title: 'Day 1',
        theme: 'Arrival, neighborhood walk, and dinner options',
        activities: [
          {
            id: 'pearl-arrival-walk',
            timeOfDay: 'Afternoon',
            title: 'Pearl District arrival walk',
            location: 'Pearl District',
            duration: '90 minutes',
            note: 'Keep the first stop light and flexible while travelers settle in.',
          },
          {
            id: 'northwest-dinner-shortlist',
            timeOfDay: 'Evening',
            title: 'Northwest dinner shortlist',
            location: 'Northwest Portland',
            duration: '2 hours',
            note: 'Compare generated dinner ideas only; no restaurant reservation or availability is claimed.',
          },
        ],
      },
      {
        id: 'day-two',
        title: 'Day 2',
        theme: 'Parks, food carts, and transit-friendly exploration',
        activities: [
          {
            id: 'washington-park-morning',
            timeOfDay: 'Morning',
            title: 'Washington Park loop',
            location: 'Washington Park',
            duration: '2 hours',
            note: 'Use this as a weather-flexible outdoor anchor.',
          },
          {
            id: 'food-cart-lunch',
            timeOfDay: 'Midday',
            title: 'Food cart lunch options',
            location: 'Central eastside or downtown',
            duration: '90 minutes',
            note: 'Generated options should be treated as planning ideas, not live inventory.',
          },
        ],
      },
      {
        id: 'day-three',
        title: 'Day 3',
        theme: 'Slow brunch and departure buffer',
        activities: [
          {
            id: 'brunch-neighborhood-choice',
            timeOfDay: 'Morning',
            title: 'Brunch neighborhood choice',
            location: 'Mississippi Avenue or Division Street',
            duration: '2 hours',
            note: 'Choose based on preferred transit route and departure timing.',
          },
          {
            id: 'departure-buffer',
            timeOfDay: 'Afternoon',
            title: 'Departure buffer',
            location: 'Lodging area',
            duration: '60 minutes',
            note: 'Leave unscheduled time for bags, transit, and budget flexibility.',
          },
        ],
      },
    ],
    logistics: {
      arrival: 'Plan around a flexible Friday arrival window.',
      localTransport: 'Use walking, light rail, and short rideshares when needed.',
      budgetNote: 'Keep meals and local transportation inside the rough budget without claiming exact prices.',
    },
    primaryActions: [
      { id: 'save-itinerary', label: 'Save itinerary' },
      { id: 'refine-budget', label: 'Refine budget' },
      { id: 'swap-activity', label: 'Swap activity' },
    ],
  } satisfies TravelUiIntent,
};
