import type { TravelUiIntent } from './travelIntent';
import { headingString } from './a2uiText';
import {
  contentFramingFromExperience,
  createSurfaceTheme,
  noSideEffectReminderFromExperience,
  secondaryActionVariant,
  sectionLabelFromExperience,
  type A2uiCompilerOptions,
} from './a2uiVisualRules';

const surfaceId = 'travel-itinerary';
const catalogId = 'https://a2ui.org/specification/v0_9/basic_catalog.json';

type A2uiMessage = Record<string, unknown>;

function literalString(value: string) {
  return value;
}

function path(value: string) {
  return { path: value };
}

export function compileTravelIntentToA2ui(
  intent: TravelUiIntent,
  options: A2uiCompilerOptions = {},
): A2uiMessage[] {
  const dailyPlans = intent.dailyPlans.map((day) => ({
    ...day,
    title: headingString(day.title),
    activities: day.activities.map((activity) => ({
      ...activity,
      title: headingString(activity.title),
    })),
  }));
  const actionIds = intent.primaryActions.map((action) => `travel-action-${action.id}`);
  const framing = displaySafeExperienceText(contentFramingFromExperience(options));
  const noSideEffectReminder =
    displaySafeExperienceText(noSideEffectReminderFromExperience(options)) ??
    'No real booking is created; no external trip, booking, or calendar system has been changed.';
  const headerChildren = [
    'title',
    'summary',
    ...(framing ? ['experience-framing'] : []),
    'experience-no-side-effects',
  ];

  const dayComponents = dailyPlans.flatMap((day) => {
    const activityCardIds = day.activities.map((activity) => `activity-${day.id}-${activity.id}`);

    return [
      {
        id: `day-${day.id}-pane`,
        component: 'Column',
        children: [`day-${day.id}-theme`, ...activityCardIds],
      },
      {
        id: `day-${day.id}-theme`,
        component: 'Text',
        text: literalString(day.theme),
      },
      ...day.activities.map((activity) => ({
        id: `activity-${day.id}-${activity.id}`,
        component: 'Card',
        child: `activity-${day.id}-${activity.id}-body`,
      })),
      ...day.activities.map((activity) => ({
        id: `activity-${day.id}-${activity.id}-body`,
        component: 'Column',
        children: [
          `activity-${day.id}-${activity.id}-title`,
          `activity-${day.id}-${activity.id}-meta`,
          `activity-${day.id}-${activity.id}-note`,
        ],
      })),
      ...day.activities.flatMap((activity) => [
        {
          id: `activity-${day.id}-${activity.id}-title`,
          component: 'Text',
          text: literalString(`${activity.timeOfDay}: ${activity.title}`),
          variant: 'h3',
        },
        {
          id: `activity-${day.id}-${activity.id}-meta`,
          component: 'Text',
          text: literalString(`${activity.location} / ${activity.duration}`),
        },
        {
          id: `activity-${day.id}-${activity.id}-note`,
          component: 'Text',
          text: literalString(activity.note),
        },
      ]),
    ];
  });

  const components = [
    {
      id: 'root',
      component: 'Column',
      children: ['header-card', 'trip-details-card', 'days-title', 'days-tabs', 'logistics-card', 'actions-row'],
    },
    {
      id: 'header-card',
      component: 'Card',
      child: 'header-column',
    },
    {
      id: 'header-column',
      component: 'Column',
      children: headerChildren,
    },
    {
      id: 'title',
      component: 'Text',
      text: literalString(headingString(intent.title)),
      variant: 'h1',
    },
    {
      id: 'summary',
      component: 'Text',
      text: literalString(intent.summary),
    },
    ...(framing
      ? [
          {
            id: 'experience-framing',
            component: 'Text',
            text: literalString(framing),
          },
        ]
      : []),
    {
      id: 'experience-no-side-effects',
      component: 'Text',
      text: literalString(noSideEffectReminder),
    },
    {
      id: 'trip-details-card',
      component: 'Card',
      child: 'trip-details-column',
    },
    {
      id: 'trip-details-column',
      component: 'Column',
      children: ['destination', 'dates', 'travelers', 'budget', 'pace', 'lodging-area', 'lodging-rationale'],
    },
    {
      id: 'destination',
      component: 'TextField',
      label: literalString('Destination'),
      value: path('/trip/destination'),
    },
    {
      id: 'dates',
      component: 'TextField',
      label: literalString('Dates'),
      value: path('/trip/dates'),
    },
    {
      id: 'travelers',
      component: 'TextField',
      label: literalString('Travelers'),
      value: path('/trip/travelers'),
      variant: 'number',
    },
    {
      id: 'budget',
      component: 'TextField',
      label: literalString('Budget'),
      value: path('/trip/budget'),
    },
    {
      id: 'pace',
      component: 'TextField',
      label: literalString('Pace'),
      value: path('/trip/pace'),
    },
    {
      id: 'lodging-area',
      component: 'TextField',
      label: literalString('Lodging area'),
      value: path('/trip/lodging/area'),
    },
    {
      id: 'lodging-rationale',
      component: 'Text',
      text: path('/trip/lodging/rationale'),
    },
    {
      id: 'days-title',
      component: 'Text',
      text: literalString(sectionLabelFromExperience(options, 'items', 'Daily itinerary')),
      variant: 'h2',
    },
    {
      id: 'days-tabs',
      component: 'Tabs',
      tabs: dailyPlans.map((day) => ({
        title: literalString(day.title),
        child: `day-${day.id}-pane`,
      })),
    },
    ...dayComponents,
    {
      id: 'logistics-card',
      component: 'Card',
      child: 'logistics-column',
    },
    {
      id: 'logistics-column',
      component: 'Column',
      children: ['logistics-title', 'arrival', 'local-transport', 'budget-note'],
    },
    {
      id: 'logistics-title',
      component: 'Text',
      text: literalString(sectionLabelFromExperience(options, 'logistics', 'Logistics')),
      variant: 'h2',
    },
    {
      id: 'arrival',
      component: 'Text',
      text: literalString(`Arrival: ${intent.logistics.arrival}`),
    },
    {
      id: 'local-transport',
      component: 'Text',
      text: literalString(`Local transport: ${intent.logistics.localTransport}`),
    },
    {
      id: 'budget-note',
      component: 'Text',
      text: literalString(`Budget note: ${intent.logistics.budgetNote}`),
    },
    {
      id: 'actions-row',
      component: 'Row',
      children: actionIds,
      align: 'center',
    },
    ...intent.primaryActions.map((action) => ({
      id: `travel-action-${action.id}`,
      component: 'Button',
      child: `travel-action-${action.id}-label`,
      variant: action.id === intent.primaryActions[0]?.id ? 'primary' : secondaryActionVariant(options),
      action: {
        event: {
          name: action.id,
          context: {
            trip: path('/trip'),
            days: path('/days'),
          },
        },
      },
    })),
    ...intent.primaryActions.map((action) => ({
      id: `travel-action-${action.id}-label`,
      component: 'Text',
      text: literalString(action.label),
    })),
  ];

  return [
    {
      version: 'v0.9',
      createSurface: {
        surfaceId,
        catalogId,
        ...(createSurfaceTheme(options) ? { theme: createSurfaceTheme(options) } : {}),
      },
    },
    {
      version: 'v0.9',
      updateDataModel: {
        surfaceId,
        path: '/trip',
        value: {
          destination: intent.destination,
          dates: intent.dates,
          travelers: String(intent.travelers),
          budget: intent.budget,
          pace: intent.pace,
          lodging: intent.lodging,
        },
      },
    },
    {
      version: 'v0.9',
      updateDataModel: {
        surfaceId,
        path: '/days',
        value: dailyPlans,
      },
    },
    {
      version: 'v0.9',
      updateComponents: {
        surfaceId,
        components,
      },
    },
  ];
}

export function collectTravelA2uiComponentIds(messages: A2uiMessage[]): string[] {
  return messages.flatMap((message) => {
    const update = message.updateComponents as { components?: Array<{ id: string }> } | undefined;
    return update?.components?.map((component) => component.id) ?? [];
  });
}

export const travelSurfaceId = surfaceId;

function displaySafeExperienceText(value: string | null) {
  const trimmed = value?.trim();
  if (!trimmed || /^[a-z0-9]+(?:[-_][a-z0-9]+)+$/.test(trimmed)) {
    return null;
  }

  return trimmed;
}
