import { headingString } from './a2uiText';
import {
  createSurfaceTheme,
  secondaryActionVariant,
  sectionLabelFromExperience,
  type A2uiCompilerOptions,
} from './a2uiVisualRules';

const catalogId = 'https://a2ui.org/specification/v0_9/basic_catalog.json';

type A2uiMessage = Record<string, unknown>;

export type WorkflowAction = {
  id: string;
  label: string;
};

export type WorkflowContextField = {
  key: string;
  label: string;
  value: string | number;
};

export type WorkflowItem = {
  id: string;
  title: string;
  meta: string[];
  summary: string;
  detailTitle: string;
  details: string[];
  supportTitle: string;
  supports: string[];
  recommendationTitle: string;
  recommendation: string;
  ownerTitle: string;
  ownerSuggestion: string;
};

export type WorkflowCompilerIntent = {
  surfaceId: string;
  title: string;
  summary: string;
  contextPath: string;
  itemsPath: string;
  criteriaKey: string;
  contextTitle: string;
  criteriaTitle: string;
  itemsTitle: string;
  contextFields: WorkflowContextField[];
  criteria: string[];
  items: WorkflowItem[];
  primaryActions: WorkflowAction[];
};

function literalString(value: string) {
  return value;
}

function path(value: string) {
  return { path: value };
}

export function compileWorkflowIntentToA2ui(
  intent: WorkflowCompilerIntent,
  options: A2uiCompilerOptions = {},
): A2uiMessage[] {
  const items = intent.items.map((item) => ({
    ...item,
    title: headingString(item.title),
  }));
  const contextFieldIds = intent.contextFields.map((field) => `context-${field.key}`);
  const criteriaIds = intent.criteria.map((_, index) => `criteria-${index}`);
  const actionIds = intent.primaryActions.map((action) => `action-${action.id}`);

  const itemPanes = items.flatMap((item, index) => {
    const detailIds = item.details.map((_, itemIndex) => `item-${item.id}-detail-${itemIndex}`);
    const supportIds = item.supports.map((_, itemIndex) => `item-${item.id}-support-${itemIndex}`);

    return [
      {
        id: `item-${item.id}-pane`,
        component: 'Column',
        children: [
          `item-${item.id}-overview-card`,
          `item-${item.id}-details-card`,
          `item-${item.id}-supports-card`,
          `item-${item.id}-recommendation-card`,
          `item-${item.id}-owner-card`,
        ],
      },
      {
        id: `item-${item.id}-overview-card`,
        component: 'Card',
        child: `item-${item.id}-overview-column`,
      },
      {
        id: `item-${item.id}-overview-column`,
        component: 'Column',
        children: [
          `item-${item.id}-title`,
          ...item.meta.map((_, metaIndex) => `item-${item.id}-meta-${metaIndex}`),
          `item-${item.id}-summary`,
        ],
      },
      {
        id: `item-${item.id}-title`,
        component: 'Text',
        text: path(`${intent.itemsPath}/${index}/title`),
        variant: 'h3',
      },
      ...item.meta.map((meta, metaIndex) => ({
        id: `item-${item.id}-meta-${metaIndex}`,
        component: 'Text',
        text: literalString(meta),
      })),
      {
        id: `item-${item.id}-summary`,
        component: 'Text',
        text: path(`${intent.itemsPath}/${index}/summary`),
      },
      {
        id: `item-${item.id}-details-card`,
        component: 'Card',
        child: `item-${item.id}-details-column`,
      },
      {
        id: `item-${item.id}-details-column`,
        component: 'Column',
        children: [`item-${item.id}-details-title`, ...detailIds],
      },
      {
        id: `item-${item.id}-details-title`,
        component: 'Text',
        text: literalString(item.detailTitle),
        variant: 'h2',
      },
      ...item.details.map((_, itemIndex) => ({
        id: `item-${item.id}-detail-${itemIndex}`,
        component: 'Text',
        text: path(`${intent.itemsPath}/${index}/details/${itemIndex}`),
      })),
      {
        id: `item-${item.id}-supports-card`,
        component: 'Card',
        child: `item-${item.id}-supports-column`,
      },
      {
        id: `item-${item.id}-supports-column`,
        component: 'Column',
        children: [`item-${item.id}-supports-title`, ...supportIds],
      },
      {
        id: `item-${item.id}-supports-title`,
        component: 'Text',
        text: literalString(item.supportTitle),
        variant: 'h2',
      },
      ...item.supports.map((_, itemIndex) => ({
        id: `item-${item.id}-support-${itemIndex}`,
        component: 'Text',
        text: path(`${intent.itemsPath}/${index}/supports/${itemIndex}`),
      })),
      {
        id: `item-${item.id}-recommendation-card`,
        component: 'Card',
        child: `item-${item.id}-recommendation-column`,
      },
      {
        id: `item-${item.id}-recommendation-column`,
        component: 'Column',
        children: [`item-${item.id}-recommendation-title`, `item-${item.id}-recommendation-body`],
      },
      {
        id: `item-${item.id}-recommendation-title`,
        component: 'Text',
        text: literalString(item.recommendationTitle),
        variant: 'h2',
      },
      {
        id: `item-${item.id}-recommendation-body`,
        component: 'Text',
        text: path(`${intent.itemsPath}/${index}/recommendation`),
      },
      {
        id: `item-${item.id}-owner-card`,
        component: 'Card',
        child: `item-${item.id}-owner-column`,
      },
      {
        id: `item-${item.id}-owner-column`,
        component: 'Column',
        children: [`item-${item.id}-owner-title`, `item-${item.id}-owner-body`],
      },
      {
        id: `item-${item.id}-owner-title`,
        component: 'Text',
        text: literalString(item.ownerTitle),
        variant: 'h2',
      },
      {
        id: `item-${item.id}-owner-body`,
        component: 'Text',
        text: path(`${intent.itemsPath}/${index}/ownerSuggestion`),
      },
    ];
  });

  const components = [
    {
      id: 'root',
      component: 'Column',
      children: ['header-card', 'context-details-card', 'criteria-card', 'items-title', 'item-tabs', 'actions-row'],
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
      text: literalString(headingString(intent.title)),
      variant: 'h1',
    },
    {
      id: 'summary',
      component: 'Text',
      text: path(`${intent.contextPath}/summary`),
    },
    {
      id: 'context-details-card',
      component: 'Card',
      child: 'context-details-column',
    },
    {
      id: 'context-details-column',
      component: 'Column',
      children: ['context-details-title', ...contextFieldIds],
    },
    {
      id: 'context-details-title',
      component: 'Text',
      text: literalString(sectionLabelFromExperience(options, 'context', intent.contextTitle)),
      variant: 'h2',
    },
    ...intent.contextFields.map((field) => ({
      id: `context-${field.key}`,
      component: 'TextField',
      label: literalString(field.label),
      value: path(`${intent.contextPath}/${field.key}`),
    })),
    {
      id: 'criteria-card',
      component: 'Card',
      child: 'criteria-column',
    },
    {
      id: 'criteria-column',
      component: 'Column',
      children: ['criteria-title', ...criteriaIds],
    },
    {
      id: 'criteria-title',
      component: 'Text',
      text: literalString(sectionLabelFromExperience(options, 'criteria', intent.criteriaTitle)),
      variant: 'h2',
    },
    ...intent.criteria.map((_, index) => ({
      id: `criteria-${index}`,
      component: 'Text',
      text: path(`${intent.contextPath}/${intent.criteriaKey}/${index}`),
    })),
    {
      id: 'items-title',
      component: 'Text',
      text: literalString(sectionLabelFromExperience(options, 'items', intent.itemsTitle)),
      variant: 'h2',
    },
    {
      id: 'item-tabs',
      component: 'Tabs',
      tabs: items.map((item) => ({
        title: literalString(item.title),
        child: `item-${item.id}-pane`,
      })),
    },
    ...itemPanes,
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
      variant: action.id === intent.primaryActions[0]?.id ? 'primary' : secondaryActionVariant(options),
      action: {
        event: {
          name: action.id,
          context: {
            context: path(intent.contextPath),
            items: path(intent.itemsPath),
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
        surfaceId: intent.surfaceId,
        catalogId,
        ...(createSurfaceTheme(options) ? { theme: createSurfaceTheme(options) } : {}),
      },
    },
    {
      version: 'v0.9',
      updateDataModel: {
        surfaceId: intent.surfaceId,
        path: intent.contextPath,
        value: {
          summary: intent.summary,
          ...Object.fromEntries(intent.contextFields.map((field) => [field.key, String(field.value)])),
          [intent.criteriaKey]: intent.criteria,
        },
      },
    },
    {
      version: 'v0.9',
      updateDataModel: {
        surfaceId: intent.surfaceId,
        path: intent.itemsPath,
        value: items.map((item) => ({
          ...item,
          details: item.details,
          supports: item.supports,
          ownerSuggestion: item.ownerSuggestion,
        })),
      },
    },
    {
      version: 'v0.9',
      updateComponents: {
        surfaceId: intent.surfaceId,
        components,
      },
    },
  ];
}

export function collectWorkflowA2uiComponentIds(messages: A2uiMessage[]): string[] {
  return messages.flatMap((message) => {
    const update = message.updateComponents as { components?: Array<{ id: string }> } | undefined;
    return update?.components?.map((component) => component.id) ?? [];
  });
}
