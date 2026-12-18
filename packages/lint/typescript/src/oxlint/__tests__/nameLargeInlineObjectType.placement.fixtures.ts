import {
  buildFivePropertyReports,
  buildInlineObjectTypeReport,
  FIVE_PROPERTY_TYPE,
} from "./nameLargeInlineObjectType.fixtures";
import { makeSourceFromLines } from "./OxlintRuleTestHelpers";
import type { InlineObjectFixture } from "./nameLargeInlineObjectType.fixtures";

const VALUE = '{ id: "1", name: "a", age: 1, tags: [], isAdmin: false }';
const MEMBER_LINES = ["a: string;", "b: string;", "c: string;", "d: string;"];

function _indentLines(
  options: Readonly<{ lines: readonly string[]; indent: string }>,
): string[] {
  return options.lines.map((line) => {
    return `${options.indent}${line}`;
  });
}

const CONTENT_FIXTURES: readonly InlineObjectFixture[] = [
  {
    path: "src/referencedTypes.ts",
    source: makeSourceFromLines([
      'import type { User } from "./user";',
      "",
      "const DEFAULTS = { limit: 10 };",
      'type Mode = "quick" | "full";',
      "",
      "export function save(options: {",
      "  user: User;",
      "  mode: Mode;",
      "  createdAt: Date;",
      "  limits: typeof DEFAULTS;",
      "  onDone: (result: { isOk: boolean }) => void;",
      "  map<U>(value: U): U;",
      "  first: string[] extends (infer Item)[] ? Item : never;",
      "  onClick: (this: HTMLElement, event: MouseEvent) => void;",
      "}): void {}",
    ]),
    reports: [buildInlineObjectTypeReport({ line: 6, propertyCount: 8 })],
    fixedSource: makeSourceFromLines([
      'import type { User } from "./user";',
      "",
      "const DEFAULTS = { limit: 10 };",
      'type Mode = "quick" | "full";',
      "",
      "type SaveOptions = {",
      "  user: User;",
      "  mode: Mode;",
      "  createdAt: Date;",
      "  limits: typeof DEFAULTS;",
      "  onDone: (result: { isOk: boolean }) => void;",
      "  map<U>(value: U): U;",
      "  first: string[] extends (infer Item)[] ? Item : never;",
      "  onClick: (this: HTMLElement, event: MouseEvent) => void;",
      "};",
      "",
      "export function save(options: SaveOptions): void {}",
    ]),
    remainingReports: [],
  },
  {
    path: "src/memberComments.ts",
    source: makeSourceFromLines([
      "export function save(options: {",
      "  /** The record's identifier. */",
      "  id: string;",
      "  // oxlint-disable-next-line typescript/no-redundant-type-constituents",
      "  name: string | string;",
      ...MEMBER_LINES.slice(1).map((line) => {
        return `  ${line}`;
      }),
      "}): void {}",
    ]),
    reports: buildFivePropertyReports([1]),
    fixedSource: makeSourceFromLines([
      "type SaveOptions = {",
      "  /** The record's identifier. */",
      "  id: string;",
      "  // oxlint-disable-next-line typescript/no-redundant-type-constituents",
      "  name: string | string;",
      ...MEMBER_LINES.slice(1).map((line) => {
        return `  ${line}`;
      }),
      "};",
      "",
      "export function save(options: SaveOptions): void {}",
    ]),
    remainingReports: [],
  },
  {
    path: "src/nestedInLarge.ts",
    source: makeSourceFromLines([
      `export function save(options: { a: string; b: string; c: string; d: string; nested: ${FIVE_PROPERTY_TYPE} }): void {}`,
    ]),
    reports: buildFivePropertyReports([1]),
    fixedSource: makeSourceFromLines([
      `type SaveOptions = { a: string; b: string; c: string; d: string; nested: ${FIVE_PROPERTY_TYPE} };`,
      "",
      "export function save(options: SaveOptions): void {}",
    ]),
    remainingReports: [],
  },
  {
    path: "src/wrappers.ts",
    source: makeSourceFromLines([
      `export function patch(options: Partial<${FIVE_PROPERTY_TYPE}>): void {}`,
      "",
      `export async function load(): Promise<Readonly<${FIVE_PROPERTY_TYPE}>> {`,
      `  return ${VALUE};`,
      "}",
      "",
      `export function find(options: ${FIVE_PROPERTY_TYPE} | undefined): void {}`,
    ]),
    reports: buildFivePropertyReports([1, 3, 7]),
    fixedSource: makeSourceFromLines([
      `type PatchOptions = ${FIVE_PROPERTY_TYPE};`,
      "",
      "export function patch(options: Partial<PatchOptions>): void {}",
      "",
      `type LoadResult = ${FIVE_PROPERTY_TYPE};`,
      "",
      "export async function load(): Promise<Readonly<LoadResult>> {",
      `  return ${VALUE};`,
      "}",
      "",
      `type FindOptions = ${FIVE_PROPERTY_TYPE};`,
      "",
      "export function find(options: FindOptions | undefined): void {}",
    ]),
    remainingReports: [],
  },
  {
    path: "src/defaultParameter.ts",
    source: makeSourceFromLines([
      `export function save(options: ${FIVE_PROPERTY_TYPE} = ${VALUE}): void {}`,
    ]),
    reports: buildFivePropertyReports([1]),
    fixedSource: makeSourceFromLines([
      `type SaveOptions = ${FIVE_PROPERTY_TYPE};`,
      "",
      `export function save(options: SaveOptions = ${VALUE}): void {}`,
    ]),
    remainingReports: [],
  },
];

const INDENTATION_FIXTURES: readonly InlineObjectFixture[] = [
  {
    path: "src/methods.ts",
    source: makeSourceFromLines([
      "export function run(",
      "  options: {",
      "    start(): void;",
      "    stop(): void;",
      "    name: string;",
      "    count: number;",
      "    isDone: boolean;",
      "  },",
      "): void {}",
    ]),
    reports: buildFivePropertyReports([2]),
    fixedSource: makeSourceFromLines([
      "type RunOptions = {",
      "  start(): void;",
      "  stop(): void;",
      "  name: string;",
      "  count: number;",
      "  isDone: boolean;",
      "};",
      "",
      "export function run(",
      "  options: RunOptions,",
      "): void {}",
    ]),
    remainingReports: [],
  },
  {
    path: "src/nestedIndent.ts",
    source: makeSourceFromLines([
      "export function outer(): void {",
      "  const save = (",
      "    options: {",
      ..._indentLines({ lines: MEMBER_LINES, indent: "      " }),
      "      e: string;",
      "    },",
      "  ): void => {};",
      '  save({ a: "", b: "", c: "", d: "", e: "" });',
      "}",
    ]),
    reports: buildFivePropertyReports([3]),
    fixedSource: makeSourceFromLines([
      "export function outer(): void {",
      "  type SaveOptions = {",
      ..._indentLines({ lines: MEMBER_LINES, indent: "    " }),
      "    e: string;",
      "  };",
      "",
      "  const save = (",
      "    options: SaveOptions,",
      "  ): void => {};",
      '  save({ a: "", b: "", c: "", d: "", e: "" });',
      "}",
    ]),
    remainingReports: [],
  },
  {
    // Reindenting would change the template literal type's text.
    path: "src/templateIndent.ts",
    source: makeSourceFromLines([
      "export function run(",
      "  options: {",
      "    banner: `first",
      "  second`;",
      ..._indentLines({ lines: MEMBER_LINES, indent: "    " }),
      "  },",
      "): void {}",
    ]),
    reports: buildFivePropertyReports([2]),
    fixedSource: makeSourceFromLines([
      "type RunOptions = {",
      "    banner: `first",
      "  second`;",
      ..._indentLines({ lines: MEMBER_LINES, indent: "    " }),
      "  };",
      "",
      "export function run(",
      "  options: RunOptions,",
      "): void {}",
    ]),
    remainingReports: [],
  },
  {
    path: "src/crlf.ts",
    source: `export function save(options: ${FIVE_PROPERTY_TYPE}): void {}\r\n`,
    reports: buildFivePropertyReports([1]),
    fixedSource: [
      `type SaveOptions = ${FIVE_PROPERTY_TYPE};`,
      "",
      "export function save(options: SaveOptions): void {}",
      "",
    ].join("\r\n"),
    remainingReports: [],
  },
];

const COMMENT_FIXTURES: readonly InlineObjectFixture[] = [
  {
    path: "src/mixed.ts",
    source: makeSourceFromLines([
      "/** Saves a person. */",
      "export function save(options: {",
      "  readonly id: string;",
      "  name?: string;",
      '  mode: "quick" | "full";',
      "  age: number;",
      "  isAdmin: boolean;",
      "}): void {}",
      "",
      `const example: ${FIVE_PROPERTY_TYPE} | undefined = undefined;`,
    ]),
    reports: buildFivePropertyReports([2, 10]),
    fixedSource: makeSourceFromLines([
      "type SaveOptions = {",
      "  readonly id: string;",
      "  name?: string;",
      '  mode: "quick" | "full";',
      "  age: number;",
      "  isAdmin: boolean;",
      "};",
      "",
      "/** Saves a person. */",
      "export function save(options: SaveOptions): void {}",
      "",
      `const example: ${FIVE_PROPERTY_TYPE} | undefined = undefined;`,
    ]),
    remainingReports: buildFivePropertyReports([10]),
    secondPassReports: buildFivePropertyReports([12]),
  },
  {
    path: "src/leadingComments.ts",
    source: makeSourceFromLines([
      'import type { Person } from "./person";',
      "",
      "/**",
      " * Saves a person.",
      " * @param options - What to save.",
      " */",
      `export function save(options: ${FIVE_PROPERTY_TYPE}): Person | undefined {`,
      "  return undefined;",
      "}",
      "",
      "// Loads a person.",
      "// oxlint-disable-next-line no-console",
      "export function load(",
      `  options: ${FIVE_PROPERTY_TYPE},`,
      "): void {}",
    ]),
    reports: buildFivePropertyReports([7, 14]),
    fixedSource: makeSourceFromLines([
      'import type { Person } from "./person";',
      "",
      `type SaveOptions = ${FIVE_PROPERTY_TYPE};`,
      "",
      "/**",
      " * Saves a person.",
      " * @param options - What to save.",
      " */",
      "export function save(options: SaveOptions): Person | undefined {",
      "  return undefined;",
      "}",
      "",
      `type LoadOptions = ${FIVE_PROPERTY_TYPE};`,
      "",
      "// Loads a person.",
      "// oxlint-disable-next-line no-console",
      "export function load(",
      "  options: LoadOptions,",
      "): void {}",
    ]),
    remainingReports: [],
  },
  {
    // A legal notice and a region directive stay above the new alias.
    path: "src/pinnedComments.ts",
    source: makeSourceFromLines([
      "/*! Copyright Example */",
      "/* oxlint-disable no-console */",
      `export function save(options: ${FIVE_PROPERTY_TYPE}): void {}`,
    ]),
    reports: buildFivePropertyReports([3]),
    fixedSource: makeSourceFromLines([
      "/*! Copyright Example */",
      "/* oxlint-disable no-console */",
      `type SaveOptions = ${FIVE_PROPERTY_TYPE};`,
      "",
      "export function save(options: SaveOptions): void {}",
    ]),
    remainingReports: [],
  },
  {
    path: "src/sameLine.ts",
    source: makeSourceFromLines([
      `export const isReady = true; export function save(options: ${FIVE_PROPERTY_TYPE}): void {}`,
    ]),
    reports: buildFivePropertyReports([1]),
    fixedSource: makeSourceFromLines([
      `export const isReady = true; type SaveOptions = ${FIVE_PROPERTY_TYPE}; export function save(options: SaveOptions): void {}`,
    ]),
    remainingReports: [],
  },
];

/** Fixtures for what `--fix` moves with a literal and where it puts it. */
export const INLINE_TYPE_PLACEMENT_FIXTURES: readonly InlineObjectFixture[] = [
  ...CONTENT_FIXTURES,
  ...INDENTATION_FIXTURES,
  ...COMMENT_FIXTURES,
];
