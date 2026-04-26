import { describe, expect, it } from 'vitest';
import { adaptA2uiMessagesForHost } from '../src/a2uiHostAdapter';
import {
  exampleRestaurantProfileMessages,
} from '../shared/a2ui-generation-profiles/restaurant/examples';
import { restaurantSurfaceId } from '../shared/a2uiCompiler';

describe('adaptA2uiMessagesForHost', () => {
  it('extracts canonical primary actions into a mobile host slot', () => {
    const messages = cloneMessages(exampleRestaurantProfileMessages);
    const label = findComponent(messages, 'action-confirm-reservation-label');
    if (label) {
      label.text = 'confirm-reservation';
    }

    const result = adaptA2uiMessagesForHost({
      a2uiMessages: messages,
      experiment: 'restaurant',
      surfaceId: restaurantSurfaceId,
      hostCapabilities: { formFactor: 'mobile-preview' },
    });

    expect(result.diagnostics).toMatchObject({
      adapted: true,
      actionCount: 2,
      sourceComponentId: 'actions-row',
    });
    expect(result.primaryActionSlot).toMatchObject({
      kind: 'primary-actions',
      actions: [
        {
          id: 'confirm-reservation',
          label: 'Confirm reservation',
          variant: 'primary',
          sourceComponentId: 'action-confirm-reservation',
          payload: { event: { name: 'confirm-reservation' } },
        },
        {
          id: 'refine-search',
          label: 'Refine search',
          variant: 'secondary',
          sourceComponentId: 'action-refine-search',
          payload: { event: { name: 'refine-search' } },
        },
      ],
    });
  });

  it('strips the inline action row without mutating original messages', () => {
    const messages = cloneMessages(exampleRestaurantProfileMessages);

    const result = adaptA2uiMessagesForHost({
      a2uiMessages: messages,
      experiment: 'restaurant',
      surfaceId: restaurantSurfaceId,
      hostCapabilities: { formFactor: 'mobile-preview' },
    });

    expect(componentIds(result.renderMessages)).not.toContain('actions-row');
    expect(componentIds(result.renderMessages)).not.toContain('action-confirm-reservation');
    expect(componentIds(result.renderMessages)).not.toContain('action-confirm-reservation-label');
    expect(componentIds(messages)).toContain('actions-row');
    expect(componentIds(messages)).toContain('action-confirm-reservation');
    expect(rootChildren(result.renderMessages)).not.toContain('actions-row');
    expect(rootChildren(messages)).toContain('actions-row');
  });

  it('falls back to original messages when no safe action row exists', () => {
    const messages = cloneMessages(exampleRestaurantProfileMessages).map((message) => {
      const update = message.updateComponents as { components?: Array<Record<string, unknown>> } | undefined;
      if (!update?.components) {
        return message;
      }

      return {
        ...message,
        updateComponents: {
          ...update,
          components: update.components.filter((component) => component.id !== 'actions-row'),
        },
      };
    });

    const result = adaptA2uiMessagesForHost({
      a2uiMessages: messages,
      experiment: 'restaurant',
      surfaceId: restaurantSurfaceId,
      hostCapabilities: { formFactor: 'mobile-preview' },
    });

    expect(result.primaryActionSlot).toBeNull();
    expect(result.renderMessages).toBe(messages);
    expect(result.diagnostics).toMatchObject({
      adapted: false,
      reason: 'no-action-row',
    });
  });

  it('falls back when an action row contains an unapproved event id', () => {
    const messages = cloneMessages(exampleRestaurantProfileMessages);
    const button = findComponent(messages, 'action-confirm-reservation') as
      | { action?: { event?: { name?: string } } }
      | undefined;
    if (button?.action?.event) {
      button.action.event.name = 'confirm-reservation-internal';
    }

    const result = adaptA2uiMessagesForHost({
      a2uiMessages: messages,
      experiment: 'restaurant',
      surfaceId: restaurantSurfaceId,
      hostCapabilities: { formFactor: 'mobile-preview' },
    });

    expect(result.primaryActionSlot).toBeNull();
    expect(result.renderMessages).toBe(messages);
    expect(result.diagnostics).toMatchObject({
      adapted: false,
      sourceComponentId: 'actions-row',
      reason: 'unsafe-action-row',
    });
  });
});

function cloneMessages(messages: Record<string, unknown>[]) {
  return JSON.parse(JSON.stringify(messages)) as Record<string, unknown>[];
}

function findComponent(messages: Record<string, unknown>[], id: string) {
  return components(messages).find((component) => component.id === id);
}

function componentIds(messages: Record<string, unknown>[]) {
  return components(messages).map((component) => component.id);
}

function components(messages: Record<string, unknown>[]) {
  return messages.flatMap((message) => {
    const update = message.updateComponents as { components?: Array<Record<string, unknown>> } | undefined;
    return update?.components ?? [];
  });
}

function rootChildren(messages: Record<string, unknown>[]) {
  const root = findComponent(messages, 'root');
  return Array.isArray(root?.children) ? root.children : [];
}
