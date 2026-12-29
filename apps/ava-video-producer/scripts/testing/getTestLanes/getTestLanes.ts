import { readFileSync, statSync } from "node:fs";
import path from "node:path";

/** What a test file needs of the process it runs in. */
export type TestLane = Readonly<{
  /**
   * Files with the same id may run in one process, one after the other. A
   * file that needs a process of its own has its path for an id.
   */
  id: string;
  /** The build of React the file has to run with. */
  react: "development" | "production";
}>;

/** What one test source does, and the test sources it imports. */
type TestSource = Readonly<{
  imports: readonly string[];
  registersHooks: boolean;
  changesProcess: boolean;
  needsReactDevelopment: boolean;
}>;

/** Tests, and the helpers and fixtures only tests import. */
const TEST_SOURCE =
  /(?:^|\/)(?:__tests__|tests)\/|\.(?:test|fixtures)\.[cm]?[jt]sx?$/;
/**
 * Stock drawing tests. Those that mount a page take its globals down after
 * each test, which the check around every shared process proves.
 */
const STOCK_DRAWING_TEST = /^src\/stock\/(?:presets|__tests__)\//;
/** Says that a helper puts back whatever it changes when its test ends. */
const RESTORES_PROCESS = /@restores-process\b/;
const COMMENTS = /\/\*[\s\S]*?\*\/|^\s*\/\/.*$/gm;
const TYPE_IMPORTS = /^\s*(?:import|export)\s+type\b[^;]*;/gm;
const IMPORTS = /\b(?:from|import)\s*\(?\s*["'](\.[^"']*)["']/g;
const EXTENSIONS = ["", ".ts", ".tsx", ".mjs", ".js", "/index.ts"];
const MODULE_HOOKS =
  /import\s*\{[^}]*\bregister(?:Hooks)?\b[^}]*\}\s*from\s*"node:module"/;
/** React's `act`, and its complaints, exist in its development build only. */
const REACT_DEVELOPMENT =
  /\bimport\b[^;]*\bact\b[^;]*\bfrom "react"|\bconsole\b.*\berror\b/;
/** Changes that the next test file in the same process would see. */
const PROCESS_CHANGES: readonly RegExp[] = [
  // The frame a drawing is made on is a global that every film test sets.
  /^(?!.*__testFrame).*\bglobalThis\b/m,
  // Spreading the environment for a child process only reads it.
  /(?<!\.\.\.)\bprocess\.env\b/,
  /\bprocess\.(?:argv|chdir|exit|exitCode|on|once|stderr|stdout)\b/,
  // A mock made through a test's own context ends with that test.
  /(?<![\w.])mock\.\w/,
  /\bconsole\.\w+\s*=[^=]/,
  /^(?:test\.)?(?:before|after|beforeEach|afterEach)\(/m,
  // Loading the linter replaces the global `WeakMap` by one whose entries are
  // dropped each time a file has been linted.
  /["']oxlint\/plugins-dev["']/,
];

/** The test source an import names, or undefined for anything else. */
function _resolveTestSource({
  root,
  file,
  specifier,
}: Readonly<{ root: string; file: string; specifier: string }>):
  | string
  | undefined {
  const base = path.posix.join(path.posix.dirname(file), specifier);
  return EXTENSIONS.map((extension) => {
    return `${base}${extension}`;
  }).find((candidate) => {
    return (
      TEST_SOURCE.test(candidate) &&
      /\.[cm]?[jt]sx?$/.test(candidate) &&
      statSync(path.join(root, candidate), { throwIfNoEntry: false })?.isFile()
    );
  });
}

function _readTestSource({
  root,
  file,
}: Readonly<{ root: string; file: string }>): TestSource {
  const source = readFileSync(path.join(root, file), "utf8");
  const text = source.replace(COMMENTS, "").replace(TYPE_IMPORTS, "");
  return {
    imports: Array.from(text.matchAll(IMPORTS)).flatMap(([, specifier]) => {
      const imported = _resolveTestSource({ root, file, specifier });
      return imported === undefined ? [] : [imported];
    }),
    registersHooks: MODULE_HOOKS.test(text),
    changesProcess:
      !RESTORES_PROCESS.test(source) &&
      PROCESS_CHANGES.some((change) => {
        return change.test(text);
      }),
    needsReactDevelopment: REACT_DEVELOPMENT.test(text),
  };
}

/** A test file and every test helper it reaches. */
function _listUsedFiles({
  file,
  read,
}: Readonly<{
  file: string;
  read: (file: string) => TestSource;
}>): ReadonlySet<string> {
  const used = new Set([file]);
  // A set walks the files that are added during the walk as well.
  used.forEach((helper) => {
    read(helper).imports.forEach((imported) => {
      used.add(imported);
    });
  });
  return used;
}

function _getLane({
  file,
  read,
}: Readonly<{ file: string; read: (file: string) => TestSource }>): TestLane {
  const used = [..._listUsedFiles({ file, read })];
  const changesProcess = used.some((helper) => {
    return read(helper).changesProcess;
  });
  if (changesProcess && !STOCK_DRAWING_TEST.test(file)) {
    return { id: file, react: "development" };
  }
  const hooks = used.filter((helper) => {
    return read(helper).registersHooks;
  });
  const needsReactDevelopment = used.some((helper) => {
    return read(helper).needsReactDevelopment;
  });
  const react = needsReactDevelopment ? "development" : "production";
  return { id: [react, ...hooks.sort()].join(" "), react };
}

/**
 * Returns the lane of each test file. Loading the renderers takes longer than
 * most files take to run, so a file gets a process of its own only when it,
 * or a test helper it uses, changes something the next file would see. Other
 * files share a process with those that load the app through the same module
 * hooks, because a module keeps the form it is first loaded in.
 *
 * Shared files draw with React's production build, as the films do, unless
 * they check what only the development build reports.
 */
export function getTestLanes({
  root,
  files,
}: Readonly<{ root: string; files: readonly string[] }>): Map<
  string,
  TestLane
> {
  const sources = new Map<string, TestSource>();
  const read = (file: string): TestSource => {
    const known = sources.get(file);
    if (known) {
      return known;
    }
    const source = _readTestSource({ root, file });
    sources.set(file, source);
    return source;
  };
  return new Map(
    files.map((file) => {
      return [file, _getLane({ file, read })] as const;
    }),
  );
}
