import { describe, expect, it } from 'vitest';
import { compileEventOpsIntentToA2ui } from '../shared/eventOpsA2uiCompiler';
import { eventOpsPromptExample } from '../shared/eventOpsPromptExample';
import { compileHomeProjectIntentToA2ui } from '../shared/homeProjectA2uiCompiler';
import { homeProjectPromptExample } from '../shared/homeProjectPromptExample';
import { compileLessonPlanIntentToA2ui } from '../shared/lessonPlanA2uiCompiler';
import { lessonPlanPromptExample } from '../shared/lessonPlanPromptExample';
import type { A2uiVisualDirective } from '../shared/a2uiVisualRules';

describe('workflow A2UI compiler', () => {
  it('compiles the three new proof surfaces into governed A2UI messages', () => {
    for (const { messages, surfaceId, contextPath, itemsPath, actionId } of [
      {
        messages: compileEventOpsIntentToA2ui(eventOpsPromptExample.intent),
        surfaceId: 'event-ops',
        contextPath: '/event',
        itemsPath: '/runbookItems',
        actionId: 'assign-shift',
      },
      {
        messages: compileLessonPlanIntentToA2ui(lessonPlanPromptExample.intent),
        surfaceId: 'lesson-plan',
        contextPath: '/lesson',
        itemsPath: '/activities',
        actionId: 'adapt-difficulty',
      },
      {
        messages: compileHomeProjectIntentToA2ui(homeProjectPromptExample.intent),
        surfaceId: 'home-project',
        contextPath: '/project',
        itemsPath: '/tasks',
        actionId: 'revise-scope',
      },
    ]) {
      expect(messages).toHaveLength(4);
      expect(messages[0]).toMatchObject({
        createSurface: {
          surfaceId,
        },
      });
      expect(messages[1]).toMatchObject({
        updateDataModel: {
          surfaceId,
          path: contextPath,
        },
      });
      expect(messages[2]).toMatchObject({
        updateDataModel: {
          surfaceId,
          path: itemsPath,
        },
      });
      expect(readComponentNames(messages)).toEqual(
        expect.arrayContaining(['Column', 'Row', 'Card', 'Text', 'TextField', 'Button', 'Tabs']),
      );
      expect(readComponentIds(messages)).toEqual(
        expect.arrayContaining(['root', 'header-card', 'context-details-card', 'criteria-card', 'item-tabs', 'actions-row']),
      );
      expect(readActionButton(messages, actionId)).toMatchObject({
        action: {
          event: {
            name: actionId,
            context: {
              context: { path: contextPath },
              items: { path: itemsPath },
            },
          },
        },
      });
      expect(collectForbiddenMessageKeys(messages)).toEqual([]);
    }
  });

  it('maps visual directives to theme tokens without changing business intent structure', () => {
    const defaultMessages = compileHomeProjectIntentToA2ui(homeProjectPromptExample.intent);
    const directedMessages = compileHomeProjectIntentToA2ui(homeProjectPromptExample.intent, {
      visualDirective: urgentDirective,
    });

    expect(defaultMessages[0]).not.toHaveProperty('createSurface.theme.visualProfileId');
    expect(directedMessages[0]).toMatchObject({
      createSurface: {
        theme: {
          primaryColor: '#B91C1C',
          agentDisplayName: 'AJKit',
          visualProfileId: 'state.urgent.v1',
        },
      },
    });
    expect(defaultMessages[1]).toEqual(directedMessages[1]);
    expect(defaultMessages[2]).toEqual(directedMessages[2]);
    expect(readComponentIds(defaultMessages)).toEqual(readComponentIds(directedMessages));
    expect(readActionButton(defaultMessages, 'revise-scope')?.action).toEqual(
      readActionButton(directedMessages, 'revise-scope')?.action,
    );
  });
});

const urgentDirective: A2uiVisualDirective = {
  version: '1.0.0',
  kind: 'a2ui_visual_directive',
  directive_id: 'home-project.a2ui-generation-profile.v0_1.state.urgent.v1',
  visual_profile_id: 'state.urgent.v1',
  tokens: {
    accentPrimary: '#B91C1C',
    accentSecondary: '#A16207',
    surface: '#FFFBFA',
    surfaceMuted: '#FEE2E2',
    text: '#18181B',
    border: '#FCA5A5',
    focusRing: '#DC2626',
  },
  component_recipes: {
    'Button.primary': 'solid-accent',
    'Button.secondary': 'outline-neutral',
    Card: 'quiet-surface',
    'Tabs.active': 'accent-tab',
  },
  constraints: {
    contrast: 'wcag-aa',
    maxAccentColors: 2,
    noRawCss: true,
  },
  provenance: {
    resolver_tool: 'resolve_a2ui_visual_directive',
    generation_profile_id: 'home-project.a2ui-generation-profile.v0_1',
  },
  rationale: ['Urgency signal selected urgent profile.'],
};

function readComponents(messages: Record<string, unknown>[]) {
  return messages.flatMap((message) => {
    const update = message.updateComponents as { components?: Array<Record<string, unknown>> } | undefined;
    return update?.components ?? [];
  });
}

function readComponentNames(messages: Record<string, unknown>[]) {
  return readComponents(messages)
    .map((component) => component.component)
    .filter(Boolean);
}

function readComponentIds(messages: Record<string, unknown>[]) {
  return readComponents(messages)
    .map((component) => component.id)
    .filter(Boolean);
}

function readActionButton(messages: Record<string, unknown>[], actionId: string) {
  return readComponents(messages).find((component) => component.id === `action-${actionId}`);
}

function collectForbiddenMessageKeys(value: unknown, path = '$'): string[] {
  if (Array.isArray(value)) {
    return value.flatMap((item, index) => collectForbiddenMessageKeys(item, `${path}[${index}]`));
  }

  if (!value || typeof value !== 'object') {
    return [];
  }

  return Object.entries(value).flatMap(([key, nested]) => {
    const nextPath = `${path}.${key}`;
    return [
      ...(key === 'className' || key === 'style' ? [nextPath] : []),
      ...collectForbiddenMessageKeys(nested, nextPath),
    ];
  });
}
