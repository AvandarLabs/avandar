import {
  buildFivePropertyReports,
  FIVE_PROPERTY_TYPE,
} from "./nameLargeInlineObjectType.fixtures";
import { makeSourceFromLines } from "./OxlintRuleTestHelpers";
import type { InlineObjectFixture } from "./nameLargeInlineObjectType.fixtures";

const VALUE = '{ id: "1", name: "a", age: 1, tags: [], isAdmin: false }';

const MODULE_FIXTURES: readonly InlineObjectFixture[] = [
  {
    // An `.mts` file is always a module, so its alias stays private.
    path: "src/moduleExtension.mts",
    source: makeSourceFromLines([
      `function save(options: ${FIVE_PROPERTY_TYPE}): void {}`,
    ]),
    reports: buildFivePropertyReports([1]),
    fixedSource: makeSourceFromLines([
      `type SaveOptions = ${FIVE_PROPERTY_TYPE};`,
      "",
      "function save(options: SaveOptions): void {}",
    ]),
    remainingReports: [],
  },
  {
    // A block-scoped alias cannot leak into a script's global scope.
    path: "src/scriptNested.ts",
    source: makeSourceFromLines([
      "function run(): void {",
      `  const save = (options: ${FIVE_PROPERTY_TYPE}): void => {};`,
      `  save(${VALUE});`,
      "}",
    ]),
    reports: buildFivePropertyReports([2]),
    fixedSource: makeSourceFromLines([
      "function run(): void {",
      `  type SaveOptions = ${FIVE_PROPERTY_TYPE};`,
      "",
      "  const save = (options: SaveOptions): void => {};",
      `  save(${VALUE});`,
      "}",
    ]),
    remainingReports: [],
  },
];

const BLOCK_FIXTURES: readonly InlineObjectFixture[] = [
  {
    path: "src/switchCase.ts",
    source: makeSourceFromLines([
      "export function run(kind: string): void {",
      "  switch (kind) {",
      '    case "save":',
      `      const save = (options: ${FIVE_PROPERTY_TYPE}): void => {};`,
      `      save(${VALUE});`,
      "  }",
      "}",
    ]),
    reports: buildFivePropertyReports([4]),
    fixedSource: makeSourceFromLines([
      "export function run(kind: string): void {",
      "  switch (kind) {",
      '    case "save":',
      `      type SaveOptions = ${FIVE_PROPERTY_TYPE};`,
      "",
      "      const save = (options: SaveOptions): void => {};",
      `      save(${VALUE});`,
      "  }",
      "}",
    ]),
    remainingReports: [],
  },
  {
    path: "src/namespace.ts",
    source: makeSourceFromLines([
      "export namespace Store {",
      `  export function save(options: ${FIVE_PROPERTY_TYPE}): void {}`,
      "}",
    ]),
    reports: buildFivePropertyReports([2]),
    fixedSource: makeSourceFromLines([
      "export namespace Store {",
      `  type SaveOptions = ${FIVE_PROPERTY_TYPE};`,
      "",
      "  export function save(options: SaveOptions): void {}",
      "}",
    ]),
    remainingReports: [],
  },
];

const LOOP_FIXTURES: readonly InlineObjectFixture[] = [
  {
    path: "src/loopInitializer.ts",
    source: makeSourceFromLines([
      `for (const save = (options: ${FIVE_PROPERTY_TYPE}): void => {}; ; ) {`,
      `  save(${VALUE});`,
      "  break;",
      "}",
      "export {};",
    ]),
    reports: buildFivePropertyReports([1]),
    fixedSource: makeSourceFromLines([
      `type SaveOptions = ${FIVE_PROPERTY_TYPE};`,
      "",
      "for (const save = (options: SaveOptions): void => {}; ; ) {",
      `  save(${VALUE});`,
      "  break;",
      "}",
      "export {};",
    ]),
    remainingReports: [],
  },
];

/** Fixtures for the scopes `--fix` puts an alias in. */
export const INLINE_TYPE_SCOPE_FIXTURES: readonly InlineObjectFixture[] = [
  ...MODULE_FIXTURES,
  ...BLOCK_FIXTURES,
  ...LOOP_FIXTURES,
];
