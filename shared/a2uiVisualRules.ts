export type A2uiVisualRules = {
  recipe_id: 'elevated-consistent-v1';
  surface_tone: 'monochrome';
  density: 'comfortable';
  hierarchy: {
    page_title: 'h1';
    section: 'h2';
    item: 'h3';
  };
  grouping: {
    header_card: true;
    details_card: true;
    section_cards: true;
    tabbed_repeated_entities: boolean;
  };
  action_emphasis: {
    max_primary_actions: 1;
    secondary_variant: 'borderless';
  };
  theme: {
    primaryColor: '#111111';
    agentDisplayName: 'AJKit';
  };
};

export type A2uiVisualSignal = {
  type: 'tone' | 'affinity' | 'urgency' | 'environment' | 'accessibility';
  value: string;
  confidence: number;
  source: {
    kind: 'prompt' | 'intent' | 'action';
    path?: string;
  };
};

export type A2uiVisualProfileId =
  | 'neutral.default.v1'
  | 'neutral.warm.v1'
  | 'neutral.cool.v1'
  | 'state.urgent.v1';

export type A2uiVisualDirective = {
  version: '1.0.0';
  kind: 'a2ui_visual_directive';
  directive_id: string;
  visual_profile_id: A2uiVisualProfileId;
  tokens: {
    accentPrimary: string;
    accentSecondary: string;
    surface: string;
    surfaceMuted: string;
    text: string;
    border: string;
    focusRing: string;
  };
  component_recipes: {
    'Button.primary': 'solid-accent';
    'Button.secondary': 'outline-neutral';
    Card: 'quiet-surface';
    'Tabs.active': 'accent-tab';
  };
  constraints: {
    contrast: 'wcag-aa';
    maxAccentColors: 2;
    noRawCss: true;
  };
  provenance: Record<string, unknown>;
  rationale: string[];
};

export type A2uiExperienceDirective = {
  version: '1.0.0';
  kind: 'a2ui_experience_directive';
  directive_id: string;
  visual: {
    visual_profile_id: A2uiVisualProfileId;
    tokens: A2uiVisualDirective['tokens'];
    component_recipes: A2uiVisualDirective['component_recipes'];
    semantic_hints: {
      imagery: string[];
      iconography: string[];
    };
  };
  layout: {
    density: 'compact' | 'comfortable' | 'spacious';
    grouping: string;
    priority_sections: string[];
    repeated_entity_presentation: 'cards' | 'tabs' | 'list';
  };
  content: {
    tone: string;
    framing: string;
    section_labels: Record<string, string>;
    empty_state: string;
    loading_state: string;
    error_state: string;
  };
  interaction: {
    primary_action_emphasis: 'first-approved-action';
    secondary_action_treatment: 'outline-neutral';
    continuation_focus: string;
    no_side_effects_reminder: string;
  };
  constraints: {
    approved_components: string[];
    approved_actions: string[];
    contrast: 'wcag-aa';
    maxAccentColors: 2;
    noRawCss: true;
    noClassNames: true;
  };
  provenance: Record<string, unknown>;
  rationale: string[];
};

export type A2uiAuthorityPacket = {
  version: '1.0.0';
  kind: 'a2ui_authority_packet';
  source: 'ajkit-mcp';
  profileId: string;
  surface: string;
  resolverTool: 'resolve_a2ui_experience_directive';
  transport: 'mcp-tool' | 'loopback-http' | 'stdio-fallback' | 'validated-neutral-fallback';
  approvedComponents: string[];
  approvedActions: string[];
  validation: {
    status: 'pass';
    checks: string[];
  };
  directive: {
    provider: 'lm-studio' | 'codex-cli' | 'test' | 'fallback';
    model: string;
    reasoningEffort?: string;
    fallback: boolean;
    fallbackReason?: string;
    attempts: number;
  };
};

export type A2uiCompilerOptions = {
  visualRules?: A2uiVisualRules | null;
  visualDirective?: A2uiVisualDirective | null;
  experienceDirective?: A2uiExperienceDirective | null;
};

export const elevatedVisualRecipeId = 'elevated-consistent-v1';
export const visualProfileIds = [
  'neutral.default.v1',
  'neutral.warm.v1',
  'neutral.cool.v1',
  'state.urgent.v1',
] as const;

export function usesElevatedVisualRecipe(options?: A2uiCompilerOptions) {
  return options?.visualRules?.recipe_id === elevatedVisualRecipeId;
}

export function usesVisualDirective(options?: A2uiCompilerOptions) {
  return Boolean(resolveEffectiveVisualDirective(options));
}

export function usesExperienceDirective(options?: A2uiCompilerOptions) {
  return options?.experienceDirective?.kind === 'a2ui_experience_directive';
}

export function createSurfaceTheme(options?: A2uiCompilerOptions) {
  const visualDirective = resolveEffectiveVisualDirective(options);
  if (visualDirective) {
    return {
      primaryColor: visualDirective.tokens.accentPrimary,
      agentDisplayName: 'AJKit',
      visualProfileId: visualDirective.visual_profile_id,
      visualTokens: visualDirective.tokens,
      componentRecipes: visualDirective.component_recipes,
      constraints: visualDirective.constraints,
    };
  }

  const visualRules = options?.visualRules;
  if (visualRules?.recipe_id !== elevatedVisualRecipeId) {
    return undefined;
  }

  return {
    primaryColor: visualRules.theme.primaryColor,
    agentDisplayName: visualRules.theme.agentDisplayName,
  };
}

export function secondaryActionVariant(options?: A2uiCompilerOptions) {
  if (usesVisualDirective(options)) {
    return 'borderless';
  }

  return usesElevatedVisualRecipe(options)
    ? options?.visualRules?.action_emphasis.secondary_variant ?? 'borderless'
    : 'default';
}

export function visualDirectiveToCssVariables(
  directive?: A2uiVisualDirective | A2uiExperienceDirective | null,
): Record<`--${string}`, string> | undefined {
  if (!directive) {
    return undefined;
  }
  const visualDirective =
    directive.kind === 'a2ui_experience_directive' ? experienceDirectiveToVisualDirective(directive) : directive;
  if (!visualDirective) {
    return undefined;
  }

  return {
    '--a2ui-token-accent-primary': visualDirective.tokens.accentPrimary,
    '--a2ui-token-accent-secondary': visualDirective.tokens.accentSecondary,
    '--a2ui-token-surface': visualDirective.tokens.surface,
    '--a2ui-token-surface-muted': visualDirective.tokens.surfaceMuted,
    '--a2ui-token-text': visualDirective.tokens.text,
    '--a2ui-token-border': visualDirective.tokens.border,
    '--a2ui-token-focus-ring': visualDirective.tokens.focusRing,
  };
}

export function experienceDirectiveToVisualDirective(
  directive?: A2uiExperienceDirective | null,
): A2uiVisualDirective | null {
  if (!directive || directive.kind !== 'a2ui_experience_directive') {
    return null;
  }

  return {
    version: '1.0.0',
    kind: 'a2ui_visual_directive',
    directive_id: directive.directive_id.replace('.experience.', '.visual.'),
    visual_profile_id: directive.visual.visual_profile_id,
    tokens: directive.visual.tokens,
    component_recipes: directive.visual.component_recipes,
    constraints: {
      contrast: 'wcag-aa',
      maxAccentColors: 2,
      noRawCss: true,
    },
    provenance: directive.provenance,
    rationale: directive.rationale,
  };
}

export function sectionLabelFromExperience(
  options: A2uiCompilerOptions | undefined,
  key: string,
  fallback: string,
) {
  const label = options?.experienceDirective?.content.section_labels[key];
  return typeof label === 'string' && label.trim().length > 0 ? label.trim() : fallback;
}

export function contentFramingFromExperience(options?: A2uiCompilerOptions) {
  return readExperienceText(options?.experienceDirective?.content.framing);
}

export function noSideEffectReminderFromExperience(options?: A2uiCompilerOptions) {
  return readExperienceText(options?.experienceDirective?.interaction.no_side_effects_reminder);
}

export function continuationFocusFromExperience(options?: A2uiCompilerOptions) {
  return readExperienceText(options?.experienceDirective?.interaction.continuation_focus);
}

export function experiencePriorityPlacesItemsFirst(options?: A2uiCompilerOptions) {
  const prioritySections = options?.experienceDirective?.layout.priority_sections ?? [];
  const firstListIndex = prioritySections.findIndex((section) =>
    /\b(items|options|candidates|restaurants|results)\b/i.test(section),
  );
  const firstDetailsIndex = prioritySections.findIndex((section) =>
    /\b(details|context|booking|summary)\b/i.test(section),
  );

  return firstListIndex >= 0 && (firstDetailsIndex < 0 || firstListIndex < firstDetailsIndex);
}

function readExperienceText(value: unknown) {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : null;
}

export function validateA2uiVisualDirectiveCandidate(value: unknown): A2uiVisualDirective {
  if (!isRecord(value)) {
    throw new Error('AJKit MCP did not return an object visual directive.');
  }

  if (value.kind !== 'a2ui_visual_directive') {
    throw new Error('AJKit MCP did not return a2ui_visual_directive.');
  }

  if (!isVisualProfileId(value.visual_profile_id)) {
    throw new Error('AJKit MCP returned an unsupported visual profile.');
  }

  const tokens = readRecord(value.tokens);
  const componentRecipes = readRecord(value.component_recipes);
  const constraints = readRecord(value.constraints);
  if (!tokens || !componentRecipes || !constraints) {
    throw new Error('AJKit visual directive is missing tokens, component recipes, or constraints.');
  }

  const tokenValues = {
    accentPrimary: readColorToken(tokens.accentPrimary, 'accentPrimary'),
    accentSecondary: readColorToken(tokens.accentSecondary, 'accentSecondary'),
    surface: readColorToken(tokens.surface, 'surface'),
    surfaceMuted: readColorToken(tokens.surfaceMuted, 'surfaceMuted'),
    text: readColorToken(tokens.text, 'text'),
    border: readColorToken(tokens.border, 'border'),
    focusRing: readColorToken(tokens.focusRing, 'focusRing'),
  };

  if (
    componentRecipes['Button.primary'] !== 'solid-accent' ||
    componentRecipes['Button.secondary'] !== 'outline-neutral' ||
    componentRecipes.Card !== 'quiet-surface' ||
    componentRecipes['Tabs.active'] !== 'accent-tab'
  ) {
    throw new Error('AJKit visual directive returned an unsupported component recipe.');
  }

  if (
    constraints.contrast !== 'wcag-aa' ||
    constraints.maxAccentColors !== 2 ||
    constraints.noRawCss !== true
  ) {
    throw new Error('AJKit visual directive returned unsupported constraints.');
  }

  if (!passesAaContrast(tokenValues.text, tokenValues.surface)) {
    throw new Error('AJKit visual directive text and surface tokens do not satisfy WCAG AA contrast.');
  }

  return {
    version: '1.0.0',
    kind: 'a2ui_visual_directive',
    directive_id:
      typeof value.directive_id === 'string' && value.directive_id.trim().length > 0
        ? value.directive_id.trim()
        : `${value.visual_profile_id}.directive`,
    visual_profile_id: value.visual_profile_id,
    tokens: tokenValues,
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
    provenance: readRecord(value.provenance) ?? {},
    rationale: Array.isArray(value.rationale)
      ? value.rationale.filter((item): item is string => typeof item === 'string')
      : [],
  };
}

export function validateA2uiExperienceDirectiveCandidate(value: unknown): A2uiExperienceDirective {
  if (!isRecord(value)) {
    throw new Error('AJKit MCP did not return an object experience directive.');
  }

  if (value.kind !== 'a2ui_experience_directive') {
    throw new Error('AJKit MCP did not return a2ui_experience_directive.');
  }

  const unsafeDirectiveReason = findUnsafeDirectiveSyntax(value);
  if (unsafeDirectiveReason) {
    throw new Error(`AJKit experience directive returned unsafe directive syntax: ${unsafeDirectiveReason}.`);
  }

  const visual = readRecord(value.visual);
  const layout = readRecord(value.layout);
  const content = readRecord(value.content);
  const interaction = readRecord(value.interaction);
  const constraints = readRecord(value.constraints);
  if (!visual || !layout || !content || !interaction || !constraints) {
    throw new Error('AJKit experience directive is missing visual, layout, content, interaction, or constraints.');
  }

  const visualProfileId = visual.visual_profile_id;
  if (!isVisualProfileId(visualProfileId)) {
    throw new Error('AJKit experience directive returned an unsupported visual profile.');
  }

  const tokens = readRecord(visual.tokens);
  const componentRecipes = readRecord(visual.component_recipes);
  if (!tokens || !componentRecipes) {
    throw new Error('AJKit experience directive is missing visual tokens or component recipes.');
  }

  const tokenValues = {
    accentPrimary: readColorToken(tokens.accentPrimary, 'accentPrimary'),
    accentSecondary: readColorToken(tokens.accentSecondary, 'accentSecondary'),
    surface: readColorToken(tokens.surface, 'surface'),
    surfaceMuted: readColorToken(tokens.surfaceMuted, 'surfaceMuted'),
    text: readColorToken(tokens.text, 'text'),
    border: readColorToken(tokens.border, 'border'),
    focusRing: readColorToken(tokens.focusRing, 'focusRing'),
  };

  if (
    componentRecipes['Button.primary'] !== 'solid-accent' ||
    componentRecipes['Button.secondary'] !== 'outline-neutral' ||
    componentRecipes.Card !== 'quiet-surface' ||
    componentRecipes['Tabs.active'] !== 'accent-tab'
  ) {
    throw new Error('AJKit experience directive returned an unsupported component recipe.');
  }

  if (
    constraints.contrast !== 'wcag-aa' ||
    constraints.maxAccentColors !== 2 ||
    constraints.noRawCss !== true ||
    constraints.noClassNames !== true
  ) {
    throw new Error('AJKit experience directive returned unsupported constraints.');
  }

  if (!passesAaContrast(tokenValues.text, tokenValues.surface)) {
    throw new Error('AJKit experience directive text and surface tokens do not satisfy WCAG AA contrast.');
  }

  const semanticHints = readRecord(visual.semantic_hints);
  return {
    version: '1.0.0',
    kind: 'a2ui_experience_directive',
    directive_id:
      typeof value.directive_id === 'string' && value.directive_id.trim().length > 0
        ? value.directive_id.trim()
        : `${visualProfileId}.experience.directive`,
    visual: {
      visual_profile_id: visualProfileId,
      tokens: tokenValues,
      component_recipes: {
        'Button.primary': 'solid-accent',
        'Button.secondary': 'outline-neutral',
        Card: 'quiet-surface',
        'Tabs.active': 'accent-tab',
      },
      semantic_hints: {
        imagery: readStringArray(semanticHints?.imagery),
        iconography: readStringArray(semanticHints?.iconography),
      },
    },
    layout: {
      density: readDensity(layout.density) ?? 'comfortable',
      grouping: readString(layout.grouping, 'context-aware grouping'),
      priority_sections: readStringArray(layout.priority_sections),
      repeated_entity_presentation: readRepeatedEntityPresentation(layout.repeated_entity_presentation) ?? 'cards',
    },
    content: {
      tone: readString(content.tone, 'focused, practical, context-aware'),
      framing: readString(content.framing, 'Frame the generated UI around the user intent and safe next actions.'),
      section_labels: readStringRecord(content.section_labels),
      empty_state: readString(content.empty_state, 'Generate an adaptive A2UI surface.'),
      loading_state: readString(content.loading_state, 'Resolving context-aware surface direction.'),
      error_state: readString(content.error_state, 'The surface could not be adapted.'),
    },
    interaction: {
      primary_action_emphasis: 'first-approved-action',
      secondary_action_treatment: 'outline-neutral',
      continuation_focus: readString(
        interaction.continuation_focus,
        'Refresh the surface around the user action while preserving safe product affordances.',
      ),
      no_side_effects_reminder: readString(
        interaction.no_side_effects_reminder,
        'Generated actions describe UI state only and must not claim real external side effects.',
      ),
    },
    constraints: {
      approved_components: readStringArray(constraints.approved_components),
      approved_actions: readStringArray(constraints.approved_actions),
      contrast: 'wcag-aa',
      maxAccentColors: 2,
      noRawCss: true,
      noClassNames: true,
    },
    provenance: readRecord(value.provenance) ?? {},
    rationale: readStringArray(value.rationale),
  };
}

function resolveEffectiveVisualDirective(options?: A2uiCompilerOptions) {
  if (options?.visualDirective?.kind === 'a2ui_visual_directive') {
    return options.visualDirective;
  }

  return experienceDirectiveToVisualDirective(options?.experienceDirective);
}

function isVisualProfileId(value: unknown): value is A2uiVisualProfileId {
  return visualProfileIds.includes(value as A2uiVisualProfileId);
}

function readColorToken(value: unknown, slot: string) {
  if (typeof value !== 'string' || !/^#[0-9A-Fa-f]{6}$/.test(value)) {
    throw new Error(`AJKit visual directive token ${slot} must be a six-digit hex color.`);
  }

  return value.toUpperCase();
}

function readDensity(value: unknown): A2uiExperienceDirective['layout']['density'] | undefined {
  return value === 'compact' || value === 'comfortable' || value === 'spacious'
    ? value
    : undefined;
}

function readRepeatedEntityPresentation(
  value: unknown,
): A2uiExperienceDirective['layout']['repeated_entity_presentation'] | undefined {
  return value === 'cards' || value === 'tabs' || value === 'list' ? value : undefined;
}

function readString(value: unknown, fallback: string) {
  return typeof value === 'string' && value.trim().length > 0 ? value.trim() : fallback;
}

function readStringArray(value: unknown) {
  return Array.isArray(value)
    ? value.map((item) => (typeof item === 'string' ? item.trim() : '')).filter(Boolean).slice(0, 12)
    : [];
}

function readStringRecord(value: unknown) {
  const record = readRecord(value);
  if (!record) {
    return {};
  }

  return Object.fromEntries(
    Object.entries(record)
      .filter(([key, entry]) => /^[a-zA-Z0-9_.-]+$/.test(key) && typeof entry === 'string' && entry.trim().length > 0)
      .map(([key, entry]) => [key, (entry as string).trim()]),
  );
}

function findUnsafeDirectiveSyntax(value: unknown, path: string[] = []): string | null {
  if (typeof value === 'string') {
    if (containsMarkup(value)) {
      return `${formatDirectivePath(path)} contains markup`;
    }
    if (containsStyleOrClassAssignment(value)) {
      return `${formatDirectivePath(path)} contains class/style assignment`;
    }
    if (isVisualSyntaxPath(path) && containsCssDeclaration(value)) {
      return `${formatDirectivePath(path)} contains CSS-like syntax`;
    }
    if (containsCssBlock(value)) {
      return `${formatDirectivePath(path)} contains CSS block syntax`;
    }
    return null;
  }
  if (Array.isArray(value)) {
    for (const [index, nested] of value.entries()) {
      const reason = findUnsafeDirectiveSyntax(nested, [...path, String(index)]);
      if (reason) {
        return reason;
      }
    }
    return null;
  }
  if (isRecord(value)) {
    for (const [key, nested] of Object.entries(value)) {
      if (/^(class|className|style|css|rawCss)$/i.test(key)) {
        return `${formatDirectivePath([...path, key])} uses a forbidden key`;
      }
      const reason = findUnsafeDirectiveSyntax(nested, [...path, key]);
      if (reason) {
        return reason;
      }
    }
    return null;
  }
  return null;
}

function formatDirectivePath(path: string[]) {
  return path.length > 0 ? path.join('.') : '<root>';
}

function isVisualSyntaxPath(path: string[]) {
  return path.includes('tokens') || path.includes('component_recipes');
}

function containsMarkup(value: string) {
  return /<\/?[a-z][\s\S]*>/i.test(value);
}

function containsStyleOrClassAssignment(value: string) {
  return /(?:^|\s)(?:class|className|style|css|rawCss)\s*[:=]/i.test(value);
}

function containsCssDeclaration(value: string) {
  return /\b[a-z-]{2,}\s*:\s*[^;{}]+;?/i.test(value);
}

function containsCssBlock(value: string) {
  return /[.#]?[a-zA-Z][\w-]*\s*\{[^}]*:[^}]*\}/.test(value);
}

function passesAaContrast(foreground: string, background: string) {
  const ratio = contrastRatio(hexToRgb(foreground), hexToRgb(background));
  return ratio >= 4.5;
}

function contrastRatio(
  foreground: { r: number; g: number; b: number },
  background: { r: number; g: number; b: number },
) {
  const light = Math.max(relativeLuminance(foreground), relativeLuminance(background));
  const dark = Math.min(relativeLuminance(foreground), relativeLuminance(background));
  return (light + 0.05) / (dark + 0.05);
}

function relativeLuminance({ r, g, b }: { r: number; g: number; b: number }) {
  const [rs, gs, bs] = [r, g, b].map((channel) => {
    const value = channel / 255;
    return value <= 0.03928 ? value / 12.92 : ((value + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * rs + 0.7152 * gs + 0.0722 * bs;
}

function hexToRgb(value: string) {
  return {
    r: Number.parseInt(value.slice(1, 3), 16),
    g: Number.parseInt(value.slice(3, 5), 16),
    b: Number.parseInt(value.slice(5, 7), 16),
  };
}

function readRecord(value: unknown) {
  return isRecord(value) ? value : undefined;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}
