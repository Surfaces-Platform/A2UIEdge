import type { RestaurantUiIntent } from './restaurantIntent';

const surfaceId = 'restaurant-booking';
const catalogId = 'https://a2ui.org/specification/v0_9/basic_catalog.json';

type A2uiMessage = Record<string, unknown>;

function literalString(value: string) {
  return value;
}

function path(value: string) {
  return { path: value };
}

export function compileRestaurantIntentToA2ui(intent: RestaurantUiIntent): A2uiMessage[] {
  const restaurantItemIds = intent.restaurants.map((restaurant) => `restaurant-${restaurant.id}`);
  const actionIds = intent.primaryActions.map((action) => `action-${action.id}`);

  const components = [
    {
      id: 'root',
      component: 'Column',
      children: ['header-card', 'details-card', 'restaurant-list-title', ...restaurantItemIds, 'actions-row'],
    },
    {
      id: 'header-card',
      component: 'Card',
      child: 'header-column',
    },
    {
      id: 'header-column',
      component: 'Column',
      children: ['title', 'summary'],
    },
    {
      id: 'title',
      component: 'Text',
      text: literalString(intent.title),
      variant: 'h1',
    },
    {
      id: 'summary',
      component: 'Text',
      text: literalString(intent.summary),
    },
    {
      id: 'details-card',
      component: 'Card',
      child: 'details-column',
    },
    {
      id: 'details-column',
      component: 'Column',
      children: ['party-size', 'date-time', 'cuisine', 'location'],
    },
    {
      id: 'party-size',
      component: 'TextField',
      label: literalString('Party size'),
      value: path('/booking/partySize'),
      variant: 'number',
    },
    {
      id: 'date-time',
      component: 'TextField',
      label: literalString('Date and time'),
      value: path('/booking/dateTime'),
    },
    {
      id: 'cuisine',
      component: 'TextField',
      label: literalString('Cuisine'),
      value: path('/booking/cuisine'),
    },
    {
      id: 'location',
      component: 'TextField',
      label: literalString('Location'),
      value: path('/booking/location'),
    },
    {
      id: 'restaurant-list-title',
      component: 'Text',
      text: literalString('Candidate restaurants'),
      variant: 'h2',
    },
    ...intent.restaurants.map((restaurant) => ({
      id: `restaurant-${restaurant.id}`,
      component: 'Card',
      child: `restaurant-${restaurant.id}-body`,
    })),
    ...intent.restaurants.map((restaurant) => ({
      id: `restaurant-${restaurant.id}-body`,
      component: 'Column',
      children: [
        `restaurant-${restaurant.id}-name`,
        `restaurant-${restaurant.id}-meta`,
        `restaurant-${restaurant.id}-note`,
      ],
    })),
    ...intent.restaurants.flatMap((restaurant) => [
      {
        id: `restaurant-${restaurant.id}-name`,
        component: 'Text',
        text: literalString(restaurant.name),
        variant: 'h3',
      },
      {
        id: `restaurant-${restaurant.id}-meta`,
        component: 'Text',
        text: literalString(`${restaurant.cuisine} / ${restaurant.area} / ${restaurant.availability}`),
      },
      {
        id: `restaurant-${restaurant.id}-note`,
        component: 'Text',
        text: literalString(restaurant.note),
      },
    ]),
    {
      id: 'actions-row',
      component: 'Row',
      children: actionIds,
      align: 'center',
    },
    ...intent.primaryActions.map((action) => ({
      id: `action-${action.id}`,
      component: 'Button',
      child: `action-${action.id}-label`,
      variant: action.id === intent.primaryActions[0]?.id ? 'primary' : 'default',
      action: {
        event: {
          name: action.id,
          context: {
            booking: path('/booking'),
            restaurants: path('/restaurants'),
          },
        },
      },
    })),
    ...intent.primaryActions.map((action) => ({
      id: `action-${action.id}-label`,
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
      },
    },
    {
      version: 'v0.9',
      updateDataModel: {
        surfaceId,
        path: '/booking',
        value: {
          partySize: String(intent.partySize),
          dateTime: intent.dateTime,
          cuisine: intent.cuisine,
          location: intent.location,
        },
      },
    },
    {
      version: 'v0.9',
      updateDataModel: {
        surfaceId,
        path: '/restaurants',
        value: intent.restaurants,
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

export function collectA2uiComponentIds(messages: A2uiMessage[]): string[] {
  return messages.flatMap((message) => {
    const update = message.updateComponents as { components?: Array<{ id: string }> } | undefined;
    return update?.components?.map((component) => component.id) ?? [];
  });
}

export const restaurantSurfaceId = surfaceId;
