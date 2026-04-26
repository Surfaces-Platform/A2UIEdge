import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { pathToFileURL } from 'node:url';
import ts from 'typescript';

type ManifestComponent = {
  name: string;
  sourceComponent: string;
  primitiveId: string;
  category: string;
  status: string;
};

type ManifestDraft = {
  schemaVersion: 'a2ui-storybook-adapter-evidence/v0.1';
  evidenceId: string;
  evidenceVersion: string;
  source: {
    type: 'storybook-csf';
    root: string;
    stories: string[];
    tokens?: string[];
  };
  renderer: {
    framework: 'react';
    a2uiVersion: '0.9';
  };
  components: ManifestComponent[];
  validation: {
    canonicalProfile: string;
  };
};

type CsfMetadata = ManifestComponent & {
  storyFile: string;
  order: number;
};

type ExtractOptions = {
  root?: string;
  tokenSources?: string[];
  evidenceId?: string;
  evidenceVersion?: string;
  cwd?: string;
};

const defaultOptions = {
  root: 'shared/a2ui-generation-profiles/evidence/storybook',
  tokenSources: ['shared/a2ui-generation-profiles/evidence/tokens/design-system.tokens.json'],
  evidenceId: 'local.ajkit.a2ui-generation-profile.storybook-evidence.v0_1',
  evidenceVersion: '0.1.0',
};

export function extractCsfManifestDraft(options: ExtractOptions = {}): ManifestDraft {
  const root = options.root ?? defaultOptions.root;
  const cwd = options.cwd ?? process.cwd();
  const absoluteRoot = resolve(cwd, root);
  const storyFiles = readdirSync(absoluteRoot)
    .filter((file) => file.endsWith('.stories.tsx'))
    .sort();

  const stories = storyFiles
    .map((storyFile) => readStoryMetadata(resolve(absoluteRoot, storyFile), storyFile))
    .sort((left, right) => left.order - right.order || left.storyFile.localeCompare(right.storyFile));

  return {
    schemaVersion: 'a2ui-storybook-adapter-evidence/v0.1',
    evidenceId: options.evidenceId ?? defaultOptions.evidenceId,
    evidenceVersion: options.evidenceVersion ?? defaultOptions.evidenceVersion,
    source: {
      type: 'storybook-csf',
      root,
      stories: stories.map((story) => story.storyFile),
      tokens: options.tokenSources ?? defaultOptions.tokenSources,
    },
    renderer: {
      framework: 'react',
      a2uiVersion: '0.9',
    },
    components: stories.map(({ name, sourceComponent, primitiveId, category, status }) => ({
      name,
      sourceComponent,
      primitiveId,
      category,
      status,
    })),
    validation: {
      canonicalProfile: 'shared/a2ui-generation-profiles/restaurant/profile.fixture.json',
    },
  };
}

function readStoryMetadata(path: string, storyFile: string): CsfMetadata {
  const source = ts.createSourceFile(path, readFileSync(path, 'utf8'), ts.ScriptTarget.Latest, true, ts.ScriptKind.TSX);
  const defaultExport = source.statements.find(ts.isExportAssignment);

  if (!defaultExport || !ts.isObjectLiteralExpression(defaultExport.expression)) {
    throw new Error(`${storyFile} must export default Storybook metadata as an object literal.`);
  }

  const metadata = defaultExport.expression;
  const component = readIdentifierProperty(metadata, 'component');
  const parameters = readObjectProperty(metadata, 'parameters');
  const a2ui = parameters ? readObjectProperty(parameters, 'a2ui') : undefined;

  if (!component || !a2ui) {
    throw new Error(`${storyFile} must define component and parameters.a2ui metadata.`);
  }

  return {
    storyFile,
    name: readStringProperty(a2ui, 'name') ?? component,
    sourceComponent: component,
    primitiveId: requiredStringProperty(a2ui, 'primitiveId', storyFile),
    category: requiredStringProperty(a2ui, 'category', storyFile),
    status: requiredStringProperty(a2ui, 'status', storyFile),
    order: readNumberProperty(a2ui, 'order') ?? Number.MAX_SAFE_INTEGER,
  };
}

function readObjectProperty(object: ts.ObjectLiteralExpression, propertyName: string) {
  const initializer = readPropertyInitializer(object, propertyName);
  return initializer && ts.isObjectLiteralExpression(initializer) ? initializer : undefined;
}

function readIdentifierProperty(object: ts.ObjectLiteralExpression, propertyName: string) {
  const initializer = readPropertyInitializer(object, propertyName);
  return initializer && ts.isIdentifier(initializer) ? initializer.text : undefined;
}

function readStringProperty(object: ts.ObjectLiteralExpression, propertyName: string) {
  const initializer = readPropertyInitializer(object, propertyName);
  return initializer && ts.isStringLiteralLike(initializer) ? initializer.text : undefined;
}

function requiredStringProperty(object: ts.ObjectLiteralExpression, propertyName: string, storyFile: string) {
  const value = readStringProperty(object, propertyName);

  if (!value) {
    throw new Error(`${storyFile} must define parameters.a2ui.${propertyName}.`);
  }

  return value;
}

function readNumberProperty(object: ts.ObjectLiteralExpression, propertyName: string) {
  const initializer = readPropertyInitializer(object, propertyName);
  return initializer && ts.isNumericLiteral(initializer) ? Number(initializer.text) : undefined;
}

function readPropertyInitializer(object: ts.ObjectLiteralExpression, propertyName: string) {
  const property = object.properties.find((member): member is ts.PropertyAssignment => {
    if (!ts.isPropertyAssignment(member)) {
      return false;
    }

    return ts.isIdentifier(member.name) && member.name.text === propertyName;
  });

  return property?.initializer;
}

function runCli() {
  const args = process.argv.slice(2);
  const root = readArg(args, '--root');
  const writePath = readArg(args, '--write');
  const manifest = extractCsfManifestDraft({ root });
  const json = `${JSON.stringify(manifest, null, 2)}\n`;

  if (writePath) {
    writeFileSync(writePath, json);
    return;
  }

  process.stdout.write(json);
}

function readArg(args: string[], name: string) {
  const index = args.indexOf(name);
  return index >= 0 ? args[index + 1] : undefined;
}

if (process.argv[1] && pathToFileURL(resolve(process.argv[1])).href === import.meta.url) {
  runCli();
}
