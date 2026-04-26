import {
  getA2uiSurfaceActionLabels,
  isProductExperiment,
  type ProductExperiment,
} from '../shared/a2uiSurfaceContracts';

type A2uiMessageRecord = Record<string, unknown>;
type A2uiComponentRecord = Record<string, unknown> & { id?: unknown; component?: unknown };

export type A2uiHostCapabilities = {
  formFactor: 'mobile-preview';
};

export type A2uiHostActionSlotAction = {
  id: string;
  label: string;
  variant: 'primary' | 'secondary';
  sourceComponentId: string;
  payload: Record<string, unknown>;
};

export type A2uiHostActionSlot = {
  kind: 'primary-actions';
  sourceComponentId: string;
  actions: A2uiHostActionSlotAction[];
};

export type A2uiHostActionSlotDiagnostics = {
  adapted: boolean;
  actionCount: number;
  formFactor: A2uiHostCapabilities['formFactor'];
  sourceComponentId?: string;
  strippedComponentIds: string[];
  reason?: string;
};

export type A2uiHostAdapterResult = {
  renderMessages: A2uiMessageRecord[];
  primaryActionSlot: A2uiHostActionSlot | null;
  diagnostics: A2uiHostActionSlotDiagnostics;
};

export function adaptA2uiMessagesForHost({
  a2uiMessages,
  experiment,
  surfaceId,
  hostCapabilities,
}: {
  a2uiMessages: A2uiMessageRecord[];
  experiment: string;
  surfaceId: string;
  hostCapabilities: A2uiHostCapabilities;
}): A2uiHostAdapterResult {
  const baseDiagnostics: A2uiHostActionSlotDiagnostics = {
    adapted: false,
    actionCount: 0,
    formFactor: hostCapabilities.formFactor,
    strippedComponentIds: [],
  };

  if (hostCapabilities.formFactor !== 'mobile-preview') {
    return {
      renderMessages: a2uiMessages,
      primaryActionSlot: null,
      diagnostics: { ...baseDiagnostics, reason: 'unsupported-form-factor' },
    };
  }

  if (!isProductExperiment(experiment)) {
    return {
      renderMessages: a2uiMessages,
      primaryActionSlot: null,
      diagnostics: { ...baseDiagnostics, reason: 'unknown-product-experiment' },
    };
  }

  const componentMap = collectComponents(a2uiMessages, surfaceId);
  const row = ['actions-row', 'recovery-actions-row']
    .map((id) => componentMap.get(id))
    .find((component) => component?.component === 'Row' && readChildIds(component).length > 0);

  if (!row || typeof row.id !== 'string') {
    return {
      renderMessages: a2uiMessages,
      primaryActionSlot: null,
      diagnostics: { ...baseDiagnostics, reason: 'no-action-row' },
    };
  }

  const actionSlot = extractActionSlot({
    actionRow: row,
    componentMap,
    experiment,
  });

  if (!actionSlot) {
    return {
      renderMessages: a2uiMessages,
      primaryActionSlot: null,
      diagnostics: {
        ...baseDiagnostics,
        sourceComponentId: row.id,
        reason: 'unsafe-action-row',
      },
    };
  }

  const strippedComponentIds = collectActionClosureIds(row, actionSlot, componentMap);

  return {
    renderMessages: stripComponentsFromMessages(a2uiMessages, surfaceId, strippedComponentIds),
    primaryActionSlot: actionSlot,
    diagnostics: {
      adapted: true,
      actionCount: actionSlot.actions.length,
      formFactor: hostCapabilities.formFactor,
      sourceComponentId: row.id,
      strippedComponentIds: Array.from(strippedComponentIds),
    },
  };
}

function collectComponents(messages: A2uiMessageRecord[], surfaceId: string) {
  const components = new Map<string, A2uiComponentRecord>();

  for (const message of messages) {
    const update = readRecord(message.updateComponents);
    if (!update || update.surfaceId !== surfaceId || !Array.isArray(update.components)) {
      continue;
    }

    for (const component of update.components) {
      if (isRecord(component) && typeof component.id === 'string') {
        components.set(component.id, component as A2uiComponentRecord);
      }
    }
  }

  return components;
}

function extractActionSlot({
  actionRow,
  componentMap,
  experiment,
}: {
  actionRow: A2uiComponentRecord;
  componentMap: Map<string, A2uiComponentRecord>;
  experiment: ProductExperiment;
}): A2uiHostActionSlot | null {
  const canonicalLabels = getA2uiSurfaceActionLabels(experiment);
  const actions = readChildIds(actionRow).map((childId, index) => {
    const button = componentMap.get(childId);
    if (!button || button.component !== 'Button') {
      return null;
    }

    const payload = readRecord(button.action);
    const event = readRecord(payload?.event);
    const actionId = typeof event?.name === 'string' ? event.name : null;
    if (!payload || !actionId) {
      return null;
    }

    const label = canonicalLabels[actionId];
    if (!label) {
      return null;
    }

    return {
      id: actionId,
      label,
      variant: index === 0 ? 'primary' : 'secondary',
      sourceComponentId: childId,
      payload,
    } satisfies A2uiHostActionSlotAction;
  });

  if (actions.some((action) => action === null)) {
    return null;
  }

  const safeActions = actions.filter((action): action is A2uiHostActionSlotAction => action !== null);
  if (safeActions.length === 0 || typeof actionRow.id !== 'string') {
    return null;
  }

  return {
    kind: 'primary-actions',
    sourceComponentId: actionRow.id,
    actions: safeActions,
  };
}

function collectActionClosureIds(
  actionRow: A2uiComponentRecord,
  actionSlot: A2uiHostActionSlot,
  componentMap: Map<string, A2uiComponentRecord>,
) {
  const ids = new Set<string>();

  if (typeof actionRow.id === 'string') {
    ids.add(actionRow.id);
  }

  for (const action of actionSlot.actions) {
    ids.add(action.sourceComponentId);
    const button = componentMap.get(action.sourceComponentId);
    if (button && typeof button.child === 'string') {
      ids.add(button.child);
    }
  }

  return ids;
}

function stripComponentsFromMessages(
  messages: A2uiMessageRecord[],
  surfaceId: string,
  strippedIds: Set<string>,
): A2uiMessageRecord[] {
  return messages.map((message) => {
    const update = readRecord(message.updateComponents);
    if (!update || update.surfaceId !== surfaceId || !Array.isArray(update.components)) {
      return cloneJson(message);
    }

    return {
      ...cloneJson(message),
      updateComponents: {
        ...cloneJson(update),
        components: update.components
          .filter((component) => !(isRecord(component) && typeof component.id === 'string' && strippedIds.has(component.id)))
          .map((component) => (isRecord(component) ? stripComponentReferences(component, strippedIds) : component)),
      },
    };
  });
}

function stripComponentReferences(component: Record<string, unknown>, strippedIds: Set<string>) {
  const next = cloneJson(component);

  if (Array.isArray(next.children)) {
    next.children = next.children.filter((child) => {
      if (typeof child === 'string') {
        return !strippedIds.has(child);
      }

      return !(isRecord(child) && typeof child.id === 'string' && strippedIds.has(child.id));
    });
  }

  if (typeof next.child === 'string' && strippedIds.has(next.child)) {
    delete next.child;
  }

  return next;
}

function readChildIds(component: A2uiComponentRecord) {
  if (!Array.isArray(component.children)) {
    return [];
  }

  return component.children.flatMap((child) => {
    if (typeof child === 'string') {
      return [child];
    }

    if (isRecord(child) && typeof child.id === 'string') {
      return [child.id];
    }

    return [];
  });
}

function readRecord(value: unknown): Record<string, unknown> | null {
  return isRecord(value) ? value : null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function cloneJson<T>(value: T): T {
  return JSON.parse(JSON.stringify(value)) as T;
}
