import type { GenerationProfileSurface } from './a2ui-generation-profiles/core/types';
import type { A2uiVisualSignal } from './a2uiVisualRules';

type ExtractVisualSignalsInput = {
  surface: GenerationProfileSurface;
  prompt: string;
  intent: unknown;
  actionContext?: unknown;
};

export function extractA2uiVisualSignals({
  surface,
  prompt,
  intent,
  actionContext,
}: ExtractVisualSignalsInput): A2uiVisualSignal[] {
  return dedupeSignals([
    ...extractPromptSignals(prompt),
    ...extractIntentSignals(surface, intent),
    ...extractActionContextSignals(actionContext),
  ]);
}

function extractPromptSignals(prompt: string): A2uiVisualSignal[] {
  const signals: A2uiVisualSignal[] = [];
  const text = prompt.toLowerCase();
  const actionName = prompt.match(/clicked "([^"]+)"/i)?.[1];

  if (/\b(warm|welcoming|cozy|earthy|sunlit|soft|friendly)\b/.test(text)) {
    signals.push(signal('tone', 'warm', 0.78, 'prompt'));
  }

  if (/\b(cool|calm|focused|minimal|quiet|precise|technical)\b/.test(text)) {
    signals.push(signal('tone', 'cool', 0.78, 'prompt'));
  }

  if (/\b(emergency|live incident|active incident|incident response|outage|time-critical|right now|asap)\b/.test(text)) {
    signals.push(signal('urgency', 'live incident or emergency', 0.86, 'prompt'));
  }

  const environmentMatch = text.match(/\b(mobile|desktop|tablet|kiosk|dark room|low light)\b/);
  if (environmentMatch?.[1]) {
    signals.push(signal('environment', environmentMatch[1].toLowerCase(), 0.62, 'prompt'));
  }

  const accessibilityMatch = text.match(/\b(high contrast|large text|screen reader|reduced motion)\b/);
  if (accessibilityMatch?.[1]) {
    signals.push(signal('accessibility', accessibilityMatch[1].toLowerCase(), 0.72, 'prompt'));
  }

  if (actionName) {
    signals.push(signal('affinity', `action:${actionName}`, 0.64, 'action'));
  }

  return signals;
}

function extractIntentSignals(surface: GenerationProfileSurface, intent: unknown): A2uiVisualSignal[] {
  const record = readRecord(intent);
  if (!record) {
    return [];
  }

  switch (surface) {
    case 'travel':
      return extractTravelSignals(record);
    case 'candidate-review':
      return extractCandidateReviewSignals(record);
    case 'issue-triage':
      return extractIssueTriageSignals(record);
    case 'event-ops':
      return extractEventOpsSignals(record);
    case 'lesson-plan':
      return extractLessonPlanSignals(record);
    case 'home-project':
      return extractHomeProjectSignals(record);
    default:
      return extractRestaurantSignals(record);
  }
}

function extractActionContextSignals(actionContext: unknown): A2uiVisualSignal[] {
  const record = readRecord(actionContext);
  if (!record) {
    return [];
  }

  const signals: A2uiVisualSignal[] = [];
  collectActionContextSignals(record, '', signals);
  return signals.slice(0, 16);
}

function collectActionContextSignals(
  value: unknown,
  path: string,
  signals: A2uiVisualSignal[],
) {
  if (signals.length >= 24) {
    return;
  }

  if (typeof value === 'string') {
    const normalized = value.trim();
    if (isUsefulContextValue(normalized)) {
      signals.push(signal('affinity', `context:${normalized}`, 0.68, 'action', path || '/'));
    }
    return;
  }

  if (typeof value === 'number' && Number.isFinite(value)) {
    signals.push(signal('affinity', `context:${value}`, 0.56, 'action', path || '/'));
    return;
  }

  if (Array.isArray(value)) {
    for (const [index, item] of value.entries()) {
      collectActionContextSignals(item, `${path}/${index}`, signals);
    }
    return;
  }

  const record = readRecord(value);
  if (!record) {
    return;
  }

  for (const [key, child] of Object.entries(record)) {
    if (key === 'id' || key.endsWith('Id') || key === 'primaryActions') {
      continue;
    }
    collectActionContextSignals(child, `${path}/${escapePathSegment(key)}`, signals);
  }
}

function extractRestaurantSignals(intent: Record<string, unknown>): A2uiVisualSignal[] {
  const signals: A2uiVisualSignal[] = [];
  addStringSignal(signals, intent.cuisine, 'affinity', 'cuisine', 0.7, '/cuisine');
  addStringSignal(signals, intent.location, 'affinity', 'location', 0.62, '/location');
  addTextToneSignals(signals, [intent.title, intent.summary], '/summary');
  return signals;
}

function extractEventOpsSignals(intent: Record<string, unknown>): A2uiVisualSignal[] {
  const signals: A2uiVisualSignal[] = [];
  const event = readRecord(intent.event);
  addStringSignal(signals, event?.name, 'affinity', 'event', 0.64, '/event/name');
  addStringSignal(signals, event?.venue, 'environment', 'venue', 0.6, '/event/venue');
  addStringSignal(signals, event?.audience, 'environment', 'audience', 0.58, '/event/audience');
  addTextToneSignals(signals, [intent.title, intent.summary, event?.operatingGoal], '/event/operatingGoal');

  const runbookItems = Array.isArray(intent.runbookItems) ? intent.runbookItems.filter(isRecord) : [];
  const riskLevels = runbookItems
    .map((item) => (typeof item.riskLevel === 'string' ? item.riskLevel : ''))
    .filter(Boolean);
  if (riskLevels.includes('critical')) {
    signals.push(signal('environment', 'risk level: critical', 0.72, 'intent', '/runbookItems/*/riskLevel'));
  } else if (riskLevels.includes('high')) {
    signals.push(signal('environment', 'risk level: high', 0.68, 'intent', '/runbookItems/*/riskLevel'));
  }

  return signals;
}

function extractLessonPlanSignals(intent: Record<string, unknown>): A2uiVisualSignal[] {
  const signals: A2uiVisualSignal[] = [];
  const classContext = readRecord(intent.classContext);
  addStringSignal(signals, classContext?.subject, 'affinity', 'subject', 0.64, '/classContext/subject');
  addStringSignal(signals, classContext?.gradeBand, 'affinity', 'gradeBand', 0.56, '/classContext/gradeBand');
  addStringSignal(signals, classContext?.learnerNeeds, 'accessibility', 'learnerNeeds', 0.74, '/classContext/learnerNeeds');
  addTextToneSignals(signals, [intent.title, intent.summary, classContext?.learningGoal], '/classContext/learningGoal');

  const activities = Array.isArray(intent.activities) ? intent.activities.filter(isRecord) : [];
  for (const [index, activity] of activities.entries()) {
    const supports = Array.isArray(activity.accessibilitySupports)
      ? activity.accessibilitySupports.filter((value): value is string => typeof value === 'string')
      : [];
    if (supports.length > 0) {
      signals.push(signal('accessibility', `supports:${supports[0]}`, 0.68, 'intent', `/activities/${index}/accessibilitySupports/0`));
    }
  }

  return signals;
}

function extractHomeProjectSignals(intent: Record<string, unknown>): A2uiVisualSignal[] {
  const signals: A2uiVisualSignal[] = [];
  const project = readRecord(intent.project);
  addStringSignal(signals, project?.space, 'affinity', 'space', 0.62, '/project/space');
  addStringSignal(signals, project?.objective, 'affinity', 'objective', 0.58, '/project/objective');
  addStringSignal(signals, project?.weekendWindow, 'environment', 'window', 0.56, '/project/weekendWindow');
  addTextToneSignals(signals, [intent.title, intent.summary, project?.objective], '/project/objective');

  const tasks = Array.isArray(intent.tasks) ? intent.tasks.filter(isRecord) : [];
  const priorities = tasks
    .map((task) => (typeof task.priority === 'string' ? task.priority : ''))
    .filter(Boolean);
  if (priorities.includes('critical')) {
    signals.push(signal('environment', 'project priority: critical', 0.7, 'intent', '/tasks/*/priority'));
  } else if (priorities.includes('high')) {
    signals.push(signal('environment', 'project priority: high', 0.66, 'intent', '/tasks/*/priority'));
  }

  return signals;
}

function extractTravelSignals(intent: Record<string, unknown>): A2uiVisualSignal[] {
  const signals: A2uiVisualSignal[] = [];
  addStringSignal(signals, intent.destination, 'affinity', 'destination', 0.68, '/destination');
  addStringSignal(signals, intent.pace, 'tone', undefined, 0.66, '/pace');
  addTextToneSignals(signals, [intent.title, intent.summary, intent.budget], '/summary');

  const dailyPlans = Array.isArray(intent.dailyPlans) ? intent.dailyPlans.filter(isRecord) : [];
  for (const [index, day] of dailyPlans.entries()) {
    addStringSignal(signals, day.theme, 'affinity', 'theme', 0.56, `/dailyPlans/${index}/theme`);
  }

  return signals;
}

function extractCandidateReviewSignals(intent: Record<string, unknown>): A2uiVisualSignal[] {
  const signals: A2uiVisualSignal[] = [];
  const role = readRecord(intent.role);
  addStringSignal(signals, role?.team, 'affinity', 'team', 0.64, '/role/team');
  addStringSignal(signals, role?.hiringGoal, 'affinity', 'hiringGoal', 0.58, '/role/hiringGoal');
  addTextToneSignals(signals, [intent.title, role?.hiringGoal], '/role/hiringGoal');
  return signals;
}

function extractIssueTriageSignals(intent: Record<string, unknown>): A2uiVisualSignal[] {
  const signals: A2uiVisualSignal[] = [];
  const triage = readRecord(intent.triage);
  addStringSignal(signals, triage?.team, 'affinity', 'team', 0.62, '/triage/team');
  addTextToneSignals(signals, [intent.title, intent.summary, triage?.releaseWindow, triage?.triageGoal], '/triage/triageGoal');

  const issues = Array.isArray(intent.issues) ? intent.issues.filter(isRecord) : [];
  const severities = issues
    .map((issue) => (typeof issue.severity === 'string' ? issue.severity : ''))
    .filter(Boolean);
  if (severities.includes('critical')) {
    signals.push(signal('environment', 'issue severity: critical', 0.72, 'intent', '/issues/*/severity'));
  } else if (severities.includes('high')) {
    signals.push(signal('environment', 'issue severity: high', 0.68, 'intent', '/issues/*/severity'));
  }

  return signals;
}

function addTextToneSignals(signals: A2uiVisualSignal[], values: unknown[], sourcePath: string) {
  const text = values.filter((value): value is string => typeof value === 'string').join(' ').toLowerCase();
  if (/\b(warm|welcoming|cozy|friendly)\b/.test(text)) {
    signals.push(signal('tone', 'warm', 0.66, 'intent', sourcePath));
  }
  if (/\b(cool|calm|focused|minimal|quiet|precise)\b/.test(text)) {
    signals.push(signal('tone', 'cool', 0.66, 'intent', sourcePath));
  }
  if (/\b(emergency|live incident|active incident|incident response|outage|time-critical|right now|asap)\b/.test(text)) {
    signals.push(signal('urgency', 'live incident or emergency', 0.82, 'intent', sourcePath));
  }
}

function addStringSignal(
  signals: A2uiVisualSignal[],
  value: unknown,
  type: A2uiVisualSignal['type'],
  prefix: string | undefined,
  confidence: number,
  path: string,
) {
  if (typeof value !== 'string' || value.trim().length === 0) {
    return;
  }

  const normalizedValue = prefix ? `${prefix}:${value.trim()}` : value.trim();
  signals.push(signal(type, normalizedValue, confidence, 'intent', path));
}

function signal(
  type: A2uiVisualSignal['type'],
  value: string,
  confidence: number,
  kind: A2uiVisualSignal['source']['kind'],
  path?: string,
): A2uiVisualSignal {
  return {
    type,
    value,
    confidence,
    source: {
      kind,
      ...(path ? { path } : {}),
    },
  };
}

function dedupeSignals(signals: A2uiVisualSignal[]) {
  const byKey = new Map<string, A2uiVisualSignal>();
  for (const next of signals) {
    const key = `${next.type}:${next.value.toLowerCase()}:${next.source.path ?? next.source.kind}`;
    const existing = byKey.get(key);
    if (!existing || next.confidence > existing.confidence) {
      byKey.set(key, next);
    }
  }

  return [...byKey.values()];
}

function isUsefulContextValue(value: string) {
  return (
    value.length > 0 &&
    value.length <= 96 &&
    !/[{}<>;]/.test(value)
  );
}

function escapePathSegment(value: string) {
  return value.replace(/~/g, '~0').replace(/\//g, '~1');
}

function readRecord(value: unknown) {
  return isRecord(value) ? value : undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
