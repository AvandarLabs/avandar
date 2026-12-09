import { createDisableReasonFixtures } from "./nativeGuidedDisableReasons.fixtures";
import { createNamingFixtures } from "./nativeGuidedNaming.fixtures";
import { createObjectTypeStyleFixtures } from "./nativeGuidedObjectTypes.fixtures";

/**
 * A file linted under the root configuration and the codes it must get. A
 * naming rule's code is followed by the name its message quotes, such as
 * `avandar(identifier-names) next`.
 */
export type GuidedFixture = Readonly<{
  path: string;
  source: string;
  codes: readonly string[];
}>;

/** A module whose only export is a default export. */
export const DEFAULT_EXPORT_SOURCE =
  "/** Value used as a default-export fixture. */\nconst value = 1;\n\nexport default value;\n";

/**
 * Builds fixtures for the files the root configuration lets keep a default
 * export: tool configuration files and entry points that load one.
 */
export function createDefaultExportFixtures(): GuidedFixture[] {
  return [
    "vite.config.ts",
    "vitest.supabase.config.ts",
    "postcss.config.js",
    "eslint/video-theme-restrictions.js",
    "eslint/plugin-restrictions.js",
    "packages/lint/typescript/src/oxlint/index.js",
    "packages/lint/css/src/stylelint/index.js",
    "packages/lint/core/src/__tests__/agentOutputVariants.fixtures.js",
    "tests/e2e/setup/globalSetup.ts",
    "tests/e2e/setup/globalTeardown.ts",
    "shared/emails/FixtureEmail.tsx",
    "plugins/fixture/src/index.tsx",
  ].map((path) => {
    return { path: path, source: DEFAULT_EXPORT_SOURCE, codes: [] };
  });
}

const COLLECTION_LOOP_CODE = "avandar(collection-loops)";
const ITEMS_HELPER_HEADER = "function _run(items: number[]): void {";

/** Wraps statements in a module-private helper, then calls it. */
function _buildHelperSource({
  header,
  bodyLines,
  call,
}: Readonly<{
  header: string;
  bodyLines: readonly string[];
  call: string;
}>): string {
  const indentedLines = bodyLines.map((line) => {
    return `  ${line}`;
  });
  return [header, ...indentedLines, "}", "", call, ""].join("\n");
}

function _createReportedLoopFixtures(): GuidedFixture[] {
  return [
    {
      path: "src/collectionLoops/forOf.ts",
      source: _buildHelperSource({
        header: ITEMS_HELPER_HEADER,
        bodyLines: ["for (const item of items) {", "  console.log(item);", "}"],
        call: "_run([1]);",
      }),
      codes: [COLLECTION_LOOP_CODE],
    },
    {
      path: "src/collectionLoops/indexWalk.ts",
      source: _buildHelperSource({
        header: ITEMS_HELPER_HEADER,
        bodyLines: [
          "for (let index: number = 0; index < items.length; index++) {",
          "  console.log(items[index]);",
          "}",
        ],
        call: "_run([1]);",
      }),
      codes: [COLLECTION_LOOP_CODE],
    },
    {
      path: "src/collectionLoops/LoopList.tsx",
      source: [
        "/** Lists each key. */",
        "export function LoopList(",
        "  props: Readonly<{ record: Record<string, number> }>,",
        "): React.JSX.Element {",
        "  const keys: string[] = [];",
        "  for (const key in props.record) {",
        "    keys.push(key);",
        "  }",
        "  return <p>{keys.join()}</p>;",
        "}",
        "",
      ].join("\n"),
      codes: [COLLECTION_LOOP_CODE],
    },
  ];
}

function _createExemptLoopFixtures(): GuidedFixture[] {
  return [
    {
      path: "src/collectionLoops/awaitedLoop.ts",
      source: _buildHelperSource({
        header: "async function _run(items: number[]): Promise<void> {",
        bodyLines: [
          "for (const item of items) {",
          "  await Promise.resolve(item);",
          "}",
        ],
        call: "await _run([1]);",
      }),
      codes: [],
    },
  ];
}

function _createDisabledLoopFixtures(): GuidedFixture[] {
  return [
    {
      path: "src/collectionLoops/disabledLoop.ts",
      source: _buildHelperSource({
        header: ITEMS_HELPER_HEADER,
        bodyLines: [
          "// oxlint-disable-next-line avandar/collection-loops -- Early exit",
          "outer: for (const item of items) {",
          "  if (item > 0) {",
          "    break outer;",
          "  }",
          "}",
        ],
        call: "_run([1]);",
      }),
      codes: [],
    },
    {
      path: "src/collectionLoops/wrappedDisableLoop.ts",
      source: _buildHelperSource({
        header: ITEMS_HELPER_HEADER,
        bodyLines: [
          "/* oxlint-disable-next-line avandar/collection-loops --",
          "   Reason wrapped to stay within the comment width */",
          "for (const item of items) {",
          "  console.log(item);",
          "}",
        ],
        call: "_run([1]);",
      }),
      codes: [],
    },
  ];
}

function _createIndexScopeFixtures(): GuidedFixture[] {
  return [
    {
      path: "src/collectionLoops/shadowedIndex.ts",
      source: _buildHelperSource({
        header: ITEMS_HELPER_HEADER,
        bodyLines: [
          "for (let index = 0; index < items.length; index++) {",
          "  for (let index = 0; index < 3; index++) {",
          "    console.log(index);",
          "  }",
          "}",
        ],
        call: "_run([1]);",
      }),
      codes: [COLLECTION_LOOP_CODE, "eslint(no-shadow)"],
    },
    _createIndexWriteFixture({
      path: "src/collectionLoops/indexWrite.ts",
      writeLine: "[index] = [index + 1];",
    }),
  ];
}

/** Builds an index walk that writes its index, so collection-loops skips it. */
function _createIndexWriteFixture({
  path,
  writeLine,
}: Readonly<{ path: string; writeLine: string }>): GuidedFixture {
  return {
    path,
    source: _buildHelperSource({
      header: ITEMS_HELPER_HEADER,
      bodyLines: [
        "for (let index = 0; index < items.length; index++) {",
        "  if (items[index] === 0) {",
        `    ${writeLine}`,
        "  }",
        "}",
      ],
      call: "_run([1]);",
    }),
    codes: ["avandar(require-imperative-reason)"],
  };
}

function _createTypedIndexWriteFixtures(): GuidedFixture[] {
  const typedIndexWrites: ReadonlyArray<readonly [string, string]> = [
    ["indexWriteAs.ts", "(index as number) = index + 1;"],
    ["indexWriteSatisfies.ts", "(index satisfies number) = index + 1;"],
    ["indexWriteNonNull.ts", "index!++;"],
    ["indexWriteTypeAssertion.ts", "(<number>index) += 1;"],
  ];
  return typedIndexWrites.map(([fileName, writeLine]) => {
    return _createIndexWriteFixture({
      path: `src/collectionLoops/${fileName}`,
      writeLine,
    });
  });
}

function _createPerPassLoopFixtures(): GuidedFixture[] {
  return [
    {
      path: "src/collectionLoops/awaitedOnce.ts",
      source: _buildHelperSource({
        header: "async function _run(items: number[]): Promise<void> {",
        bodyLines: [
          "for (const item of await Promise.resolve(items)) {",
          "  console.log(item);",
          "}",
        ],
        call: "await _run([1]);",
      }),
      codes: [COLLECTION_LOOP_CODE],
    },
    {
      path: "src/collectionLoops/awaitUsingLoop.ts",
      source: _buildHelperSource({
        header:
          "async function _run(items: AsyncDisposable[]): Promise<void> {",
        bodyLines: [
          "for (const item of items) {",
          "  await using handle = item;",
          "  console.log(handle);",
          "}",
        ],
        call: "await _run([]);",
      }),
      codes: [],
    },
  ];
}

/**
 * Builds TypeScript and TSX fixtures for `avandar/collection-loops`: loops
 * it reports, a shadowed index, an index written in the body, including
 * through a type wrapper, loops whose await or `await using` runs once or on
 * every pass, and loops under a reasoned disable in line form, on a labeled
 * loop, and in wrapped block form.
 */
export function createCollectionLoopFixtures(): GuidedFixture[] {
  return [
    ..._createReportedLoopFixtures(),
    ..._createExemptLoopFixtures(),
    ..._createDisabledLoopFixtures(),
    ..._createIndexScopeFixtures(),
    ..._createTypedIndexWriteFixtures(),
    ..._createPerPassLoopFixtures(),
  ];
}

const CLASS_DECLARATION_CODE = "avandar(class-declarations)";

function _createAmbientClassFixtures(): GuidedFixture[] {
  return [
    {
      path: "src/classDeclarations/declaredClasses.ts",
      source: [
        "declare class Local {}",
        "",
        "/** A class some other module defines. */",
        "export declare class Shared {}",
        "",
        "console.log(Local);",
        "",
      ].join("\n"),
      codes: [],
    },
    {
      path: "src/classDeclarations/ambient.d.ts",
      source: "/** A class a script defines. */\nclass Global {}\n",
      codes: [],
    },
    {
      path: "src/classDeclarations/declaredModules.ts",
      source: [
        'declare module "fixture-library" {',
        "  /** A class the library defines. */",
        "  export class Library {}",
        "}",
        "",
        "declare global {",
        "  /** A class the page defines. */",
        "  class Page {}",
        "}",
        "",
        "export {};",
        "",
      ].join("\n"),
      codes: [],
    },
  ];
}

function _createImportEqualsFixtures(): GuidedFixture[] {
  return [
    {
      path: "src/classDeclarations/importEquals.ts",
      source: [
        'import React = require("react");',
        "",
        "/** Renders nothing. */",
        "export class Empty extends React.Component {}",
        "",
      ].join("\n"),
      codes: [CLASS_DECLARATION_CODE, "typescript(no-require-imports)"],
    },
    {
      path: "src/classDeclarations/importAlias.ts",
      source: [
        "declare namespace Library {",
        "  class Base {}",
        "}",
        "",
        "import Base = Library.Base;",
        "",
        "/** Extends an aliased class. */",
        "export class Derived extends Base {}",
        "",
      ].join("\n"),
      codes: [CLASS_DECLARATION_CODE, "typescript(no-namespace)"],
    },
  ];
}

/**
 * Builds TypeScript and TSX fixtures for `avandar/class-declarations`: a
 * plain class it reports, a React error boundary that extends an imported
 * library class, ambient classes it skips, and classes extending
 * `import x = ...` bindings, which it reports.
 */
export function createClassDeclarationFixtures(): GuidedFixture[] {
  return [
    ..._createAmbientClassFixtures(),
    ..._createImportEqualsFixtures(),
    {
      path: "src/classDeclarations/Store.tsx",
      source: [
        "/** Holds one value. */",
        "export class Store {",
        "  value: number = 1;",
        "}",
        "",
      ].join("\n"),
      codes: [CLASS_DECLARATION_CODE],
    },
    {
      path: "src/classDeclarations/Boundary.tsx",
      source: [
        'import { Component } from "react";',
        "",
        "type Props = Readonly<{ children: React.ReactNode }>;",
        "",
        "/** Renders its children. */",
        "export class Boundary extends Component<Props> {",
        "  /** Returns the content provided by the parent. */",
        "  render(): React.ReactNode {",
        "    return this.props.children;",
        "  }",
        "}",
        "",
      ].join("\n"),
      codes: [],
    },
  ];
}

/**
 * Builds the TypeScript and TSX fixtures for every custom `avandar/*` rule
 * the root configuration enables.
 */
export function createCustomRuleFixtures(): GuidedFixture[] {
  return [
    ...createCollectionLoopFixtures(),
    ...createClassDeclarationFixtures(),
    ...createNamingFixtures(),
    ...createObjectTypeStyleFixtures(),
    ...createDisableReasonFixtures(),
  ];
}
