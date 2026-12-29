import {
  buildFivePropertyReports,
  FIVE_PROPERTY_TYPE,
} from "./nameLargeInlineObjectType.fixtures";
import { makeSourceFromLines } from "./OxlintRuleTestHelpers";
import type { InlineObjectFixture } from "./nameLargeInlineObjectType.fixtures";

const GENERIC_TYPE = "{ value: T; a: string; b: string; c: string; d: string }";
const CONSTRAINED_TYPE =
  "{ value: U; a: string; b: string; c: string; d: string }";

/** Regression fixtures for names and edit groups that cross scopes. */
export const INLINE_TYPE_SAFETY_FIXTURES: readonly InlineObjectFixture[] = [
  {
    path: "src/genericOverload.ts",
    source: makeSourceFromLines([
      "export function save(id: string): void;",
      `export function save<T>(options: ${GENERIC_TYPE}): void;`,
      "export function save(input: unknown): void {}",
    ]),
    reports: buildFivePropertyReports([2]),
    fixedSource: makeSourceFromLines([
      `type SaveOptions<T> = ${GENERIC_TYPE};`,
      "",
      "export function save(id: string): void;",
      "export function save<T>(options: SaveOptions<T>): void;",
      "export function save(input: unknown): void {}",
    ]),
    remainingReports: [],
  },
  {
    path: "src/typeofOverload.ts",
    source: makeSourceFromLines([
      "export function save(id: number): void;",
      "export function save(id: string, options: {",
      "  value: typeof id; a: string; b: string; c: string; d: string;",
      "}): void;",
      "export function save(id: unknown, options?: unknown): void {}",
    ]),
    reports: buildFivePropertyReports([2]),
  },
  {
    path: "src/sharedTypeAndValueName.ts",
    source: makeSourceFromLines([
      `export function save<T>(T: string, options: ${GENERIC_TYPE}): void {}`,
    ]),
    reports: buildFivePropertyReports([1]),
    fixedSource: makeSourceFromLines([
      `type SaveOptions<T> = ${GENERIC_TYPE};`,
      "",
      "export function save<T>(T: string, options: SaveOptions<T>): void {}",
    ]),
    remainingReports: [],
  },
  {
    path: "src/sharedTypeAndValueNameTypeof.ts",
    source: makeSourceFromLines([
      "export function save<T>(T: string, options: {",
      "  type: T; value: typeof T; a: string; b: string; c: string;",
      "}): void {}",
    ]),
    reports: buildFivePropertyReports([1]),
  },
  {
    path: "src/implicitArguments.ts",
    source: makeSourceFromLines([
      "export function save(options: {",
      "  args: typeof arguments; a: string; b: string; c: string; d: string;",
      "}): void {}",
    ]),
    reports: buildFivePropertyReports([1]),
  },
  {
    path: "src/thisConstraint.ts",
    source: makeSourceFromLines([
      "export class Store {",
      `  save<T extends this>(options: ${GENERIC_TYPE}): void {}`,
      "}",
    ]),
    reports: buildFivePropertyReports([2]),
  },
  {
    path: "src/shadowedConstraint.ts",
    source: makeSourceFromLines([
      "export class Store<T, U extends T> {",
      `  save<T>(options: ${CONSTRAINED_TYPE}): void {}`,
      "}",
    ]),
    reports: buildFivePropertyReports([2]),
  },
  {
    path: "src/constraintNameCapture.ts",
    source: makeSourceFromLines([
      "type A = { a: string };",
      "export class Store<T extends A> {",
      "  save<A extends number>(options: {",
      "    value: T; a: A; b: string; c: string; d: string;",
      "  }): void {}",
      "}",
    ]),
    reports: buildFivePropertyReports([3]),
    fixedSource: makeSourceFromLines([
      "type A = { a: string };",
      "type SaveOptions<T extends A, A2 extends number> = {",
      "  value: T; a: A2; b: string; c: string; d: string;",
      "};",
      "",
      "export class Store<T extends A> {",
      "  save<A extends number>(options: SaveOptions<T, A>): void {}",
      "}",
    ]),
    remainingReports: [],
  },
  {
    path: "src/constraintLineDirective.ts",
    source: makeSourceFromLines([
      "export function save<",
      "  // @ts-expect-error",
      "  T extends Missing,",
      `>(options: ${GENERIC_TYPE}): void {}`,
    ]),
    reports: buildFivePropertyReports([4]),
  },
  {
    path: "src/nextNodeDirective.ts",
    source: makeSourceFromLines([
      "export function save(options:",
      "  /* prettier-ignore */",
      `  ${FIVE_PROPERTY_TYPE}`,
      "): void {}",
    ]),
    reports: buildFivePropertyReports([3]),
  },
  {
    path: "src/overlappingGroups.ts",
    source: makeSourceFromLines([
      "export class Store {",
      `  save(options: ${FIVE_PROPERTY_TYPE}): void {`,
      `    function load(options: ${FIVE_PROPERTY_TYPE}): void {}`,
      "  }",
      `  read(): ${FIVE_PROPERTY_TYPE} { throw new Error(); }`,
      "}",
    ]),
    reports: buildFivePropertyReports([2, 3, 5]),
    fixedSource: makeSourceFromLines([
      `type SaveOptions = ${FIVE_PROPERTY_TYPE};`,
      "",
      `type ReadResult = ${FIVE_PROPERTY_TYPE};`,
      "",
      "export class Store {",
      "  save(options: SaveOptions): void {",
      `    type LoadOptions = ${FIVE_PROPERTY_TYPE};`,
      "",
      "    function load(options: LoadOptions): void {}",
      "  }",
      "  read(): ReadResult { throw new Error(); }",
      "}",
    ]),
    remainingReports: buildFivePropertyReports([3, 5]),
    secondPassReports: [],
  },
  {
    path: "src/arrayDestructured.ts",
    source: makeSourceFromLines([
      "export function save([first]: {",
      "  [Symbol.iterator](): Iterator<string>;",
      "  a: string; b: string; c: string; d: string;",
      "}): void {}",
    ]),
    reports: buildFivePropertyReports([1]),
    fixedSource: makeSourceFromLines([
      "type SaveOptions = {",
      "  [Symbol.iterator](): Iterator<string>;",
      "  a: string; b: string; c: string; d: string;",
      "};",
      "",
      "export function save([first]: SaveOptions): void {}",
    ]),
    remainingReports: [],
  },
  {
    path: "src/genericConstructor.ts",
    source: makeSourceFromLines([
      "export class Box<T> {",
      `  constructor(options: ${GENERIC_TYPE}) {}`,
      "}",
    ]),
    reports: buildFivePropertyReports([2]),
    fixedSource: makeSourceFromLines([
      `type BoxOptions<T> = ${GENERIC_TYPE};`,
      "",
      "export class Box<T> {",
      "  constructor(options: BoxOptions<T>) {}",
      "}",
    ]),
    remainingReports: [],
  },
  {
    // A next-line directive on the literal's last line targets the code
    // after the literal, which the directive would leave behind.
    path: "src/lastLineDirective.ts",
    source: makeSourceFromLines([
      "export function save(options: {",
      "  a: string; b: string; c: string; d: string;",
      "  e: string; /* oxlint-disable-next-line no-console */ }): void {",
      '  console.log("saved");',
      "}",
    ]),
    reports: buildFivePropertyReports([1]),
  },
];
