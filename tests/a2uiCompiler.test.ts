import { MessageProcessor } from '@a2ui/web_core/v0_9';
import { basicCatalog } from '@a2ui/react/v0_9';
import { describe, expect, it } from 'vitest';
import {
  collectA2uiComponentIds,
  compileRestaurantIntentToA2ui,
  restaurantSurfaceId,
} from '../shared/a2uiCompiler';
import type { RestaurantUiIntent } from '../shared/restaurantIntent';

const intent: RestaurantUiIntent = {
  title: 'Dinner near Hayes Valley',
  summary: 'A two-person Italian reservation for tomorrow evening.',
  partySize: 2,
  dateTime: 'tomorrow at 7 PM',
  cuisine: 'Italian',
  location: 'Hayes Valley',
  restaurants: [
    {
      id: 'bella-sera',
      name: 'Bella Sera',
      cuisine: 'Italian',
      area: 'Hayes Valley',
      availability: '7:00 PM',
      note: 'Quiet tables and fresh pasta.',
    },
  ],
  primaryActions: [
    { id: 'confirm-reservation', label: 'Confirm reservation' },
    { id: 'refine-search', label: 'Refine search' },
  ],
};

describe('compileRestaurantIntentToA2ui', () => {
  it('compiles a stable v0.9 message sequence', () => {
    const messages = compileRestaurantIntentToA2ui(intent);

    expect(messages).toMatchSnapshot();
  });

  it('generates unique component IDs', () => {
    const messages = compileRestaurantIntentToA2ui(intent);
    const ids = collectA2uiComponentIds(messages);

    expect(new Set(ids).size).toBe(ids.length);
    expect(ids).toContain('root');
    expect(ids).toContain('action-confirm-reservation');
  });

  it('emits actions and can be consumed by the A2UI processor', () => {
    const messages = compileRestaurantIntentToA2ui(intent);
    const processor = new MessageProcessor([basicCatalog]);

    expect(() => processor.processMessages(messages as never)).not.toThrow();
    expect(processor.model.getSurface(restaurantSurfaceId)).toBeTruthy();

    const update = messages.find((message) => 'updateComponents' in message);
    const components = (update?.updateComponents as { components: Array<Record<string, unknown>> }).components;
    const actionComponent = components.find((component) => component.id === 'action-confirm-reservation');

    expect(actionComponent).toMatchObject({
      component: 'Button',
      action: { event: { name: 'confirm-reservation' } },
    });
  });

  it('strips leading Markdown heading markers from generated restaurant headings', () => {
    const messages = compileRestaurantIntentToA2ui({
      ...intent,
      title: '## Dinner near Hayes Valley',
      restaurants: [{ ...intent.restaurants[0]!, name: '### Bella Sera' }],
    });
    const update = messages.find((message) => 'updateComponents' in message);
    const components = (update?.updateComponents as { components: Array<Record<string, unknown>> }).components;
    const restaurantsDataModel = messages.find(
      (message) => (message.updateDataModel as { path?: string } | undefined)?.path === '/restaurants',
    )?.updateDataModel as { value?: Array<{ name?: string }> } | undefined;

    expect(components.find((component) => component.id === 'title')).toMatchObject({
      text: 'Dinner near Hayes Valley',
      variant: 'h1',
    });
    expect(components.find((component) => component.id === 'restaurant-bella-sera-name')).toMatchObject({
      text: 'Bella Sera',
      variant: 'h3',
    });
    expect(components.find((component) => component.id === 'restaurant-list-title')).toMatchObject({
      text: 'Candidate restaurants',
      variant: 'h2',
    });
    expect(restaurantsDataModel?.value?.[0]?.name).toBe('Bella Sera');
  });
});
