import {
  buildFivePropertyReports,
  FIVE_PROPERTY_TYPE,
} from "./nameLargeInlineObjectType.fixtures";
import { makeSourceFromLines } from "./OxlintRuleTestHelpers";
import type { InlineObjectFixture } from "./nameLargeInlineObjectType.fixtures";

const VALUE = '{ id: "1", name: "a", age: 1, tags: [], isAdmin: false }';
const GENERIC_MEMBERS = "label: string; rank: number; isActive: boolean";

const FUNCTION_FIXTURES: readonly InlineObjectFixture[] = [
  {
    path: "src/parameter.ts",
    source: makeSourceFromLines([
      `export function save(options: ${FIVE_PROPERTY_TYPE}): void {}`,
    ]),
    reports: buildFivePropertyReports([1]),
    fixedSource: makeSourceFromLines([
      `type SaveOptions = ${FIVE_PROPERTY_TYPE};`,
      "",
      "export function save(options: SaveOptions): void {}",
    ]),
    remainingReports: [],
  },
  {
    path: "src/readonlyParameter.ts",
    source: makeSourceFromLines([
      `export function save(options: Readonly<${FIVE_PROPERTY_TYPE}>): void {}`,
    ]),
    reports: buildFivePropertyReports([1]),
    fixedSource: makeSourceFromLines([
      `type SaveOptions = ${FIVE_PROPERTY_TYPE};`,
      "",
      "export function save(options: Readonly<SaveOptions>): void {}",
    ]),
    remainingReports: [],
  },
  {
    path: "src/returnType.ts",
    source: makeSourceFromLines([
      `export function load(): ${FIVE_PROPERTY_TYPE} {`,
      `  return ${VALUE};`,
      "}",
    ]),
    reports: buildFivePropertyReports([1]),
    fixedSource: makeSourceFromLines([
      `type LoadResult = ${FIVE_PROPERTY_TYPE};`,
      "",
      "export function load(): LoadResult {",
      `  return ${VALUE};`,
      "}",
    ]),
    remainingReports: [],
  },
  {
    path: "src/independentFunctions.ts",
    source: makeSourceFromLines([
      `export function save({ id }: Readonly<${FIVE_PROPERTY_TYPE}>): string {`,
      "  return id;",
      "}",
      "",
      `export function load(): ${FIVE_PROPERTY_TYPE} {`,
      `  return ${VALUE};`,
      "}",
    ]),
    reports: buildFivePropertyReports([1, 5]),
    fixedSource: makeSourceFromLines([
      `type SaveOptions = ${FIVE_PROPERTY_TYPE};`,
      "",
      "export function save({ id }: Readonly<SaveOptions>): string {",
      "  return id;",
      "}",
      "",
      `type LoadResult = ${FIVE_PROPERTY_TYPE};`,
      "",
      "export function load(): LoadResult {",
      `  return ${VALUE};`,
      "}",
    ]),
    remainingReports: [],
  },
  {
    // Both aliases go above the same declaration, so Oxlint applies one per
    // pass and the second pass extracts the other.
    path: "src/competing.ts",
    source: makeSourceFromLines([
      `export function save(options: ${FIVE_PROPERTY_TYPE}): ${FIVE_PROPERTY_TYPE} {`,
      "  return options;",
      "}",
    ]),
    reports: buildFivePropertyReports([1, 1]),
    fixedSource: makeSourceFromLines([
      `type SaveOptions = ${FIVE_PROPERTY_TYPE};`,
      "",
      `export function save(options: SaveOptions): ${FIVE_PROPERTY_TYPE} {`,
      "  return options;",
      "}",
    ]),
    remainingReports: buildFivePropertyReports([1]),
    secondPassSource: makeSourceFromLines([
      `type SaveOptions = ${FIVE_PROPERTY_TYPE};`,
      "",
      `type SaveResult = ${FIVE_PROPERTY_TYPE};`,
      "",
      "export function save(options: SaveOptions): SaveResult {",
      "  return options;",
      "}",
    ]),
    secondPassReports: [],
  },
  {
    path: "src/privateHelper.ts",
    source: makeSourceFromLines([
      `function _save(options: ${FIVE_PROPERTY_TYPE}): void {}`,
      "",
      "export function run(): void {",
      `  _save(${VALUE});`,
      "}",
    ]),
    reports: buildFivePropertyReports([1]),
    fixedSource: makeSourceFromLines([
      `type SaveOptions = ${FIVE_PROPERTY_TYPE};`,
      "",
      "function _save(options: SaveOptions): void {}",
      "",
      "export function run(): void {",
      `  _save(${VALUE});`,
      "}",
    ]),
    remainingReports: [],
  },
  {
    path: "src/defaultExport.ts",
    source: makeSourceFromLines([
      `export default function save(options: ${FIVE_PROPERTY_TYPE}): void {}`,
    ]),
    reports: buildFivePropertyReports([1]),
    fixedSource: makeSourceFromLines([
      `type SaveOptions = ${FIVE_PROPERTY_TYPE};`,
      "",
      "export default function save(options: SaveOptions): void {}",
    ]),
    remainingReports: [],
  },
  {
    // Nothing may separate overloads, so the alias goes above the first.
    path: "src/overload.ts",
    source: makeSourceFromLines([
      "export function save(options: string): void;",
      `export function save(options: ${FIVE_PROPERTY_TYPE}): void;`,
      "export function save(options: unknown): void {}",
    ]),
    reports: buildFivePropertyReports([2]),
    fixedSource: makeSourceFromLines([
      `type SaveOptions = ${FIVE_PROPERTY_TYPE};`,
      "",
      "export function save(options: string): void;",
      "export function save(options: SaveOptions): void;",
      "export function save(options: unknown): void {}",
    ]),
    remainingReports: [],
  },
  {
    path: "src/arrowFunction.ts",
    source: makeSourceFromLines([
      `export const save = (options: ${FIVE_PROPERTY_TYPE}): void => {};`,
    ]),
    reports: buildFivePropertyReports([1]),
    fixedSource: makeSourceFromLines([
      `type SaveOptions = ${FIVE_PROPERTY_TYPE};`,
      "",
      "export const save = (options: SaveOptions): void => {};",
    ]),
    remainingReports: [],
  },
  {
    // The enclosing function's `T` is in scope where the alias goes.
    path: "src/nestedFunctions.ts",
    source: makeSourceFromLines([
      "export function outer<T>(value: T): void {",
      "  const save = (options: { a: T; b: string; c: string; d: string; e: string }): void => {};",
      '  save({ a: value, b: "", c: "", d: "", e: "" });',
      "  {",
      `    function load(): ${FIVE_PROPERTY_TYPE} {`,
      `      return ${VALUE};`,
      "    }",
      "    load();",
      "  }",
      "}",
    ]),
    reports: buildFivePropertyReports([2, 5]),
    fixedSource: makeSourceFromLines([
      "export function outer<T>(value: T): void {",
      "  type SaveOptions = { a: T; b: string; c: string; d: string; e: string };",
      "",
      "  const save = (options: SaveOptions): void => {};",
      '  save({ a: value, b: "", c: "", d: "", e: "" });',
      "  {",
      `    type LoadResult = ${FIVE_PROPERTY_TYPE};`,
      "",
      "    function load(): LoadResult {",
      `      return ${VALUE};`,
      "    }",
      "    load();",
      "  }",
      "}",
    ]),
    remainingReports: [],
  },
];

const GENERIC_FIXTURES: readonly InlineObjectFixture[] = [
  {
    path: "src/genericParameter.ts",
    source: makeSourceFromLines([
      `export function save<T>(options: { value: T; ${GENERIC_MEMBERS}; isPublic: boolean }): void {}`,
    ]),
    reports: buildFivePropertyReports([1]),
    fixedSource: makeSourceFromLines([
      `type SaveOptions<T> = { value: T; ${GENERIC_MEMBERS}; isPublic: boolean };`,
      "",
      "export function save<T>(options: SaveOptions<T>): void {}",
    ]),
    remainingReports: [],
  },
  {
    // `T` is not written in the literal, but `K`'s constraint needs it.
    path: "src/genericConstraint.ts",
    source: makeSourceFromLines([
      `export function pick<T, K extends keyof T, Extra>(options: { key: K; ${GENERIC_MEMBERS}; isPublic: boolean }): Extra | undefined {`,
      "  return undefined;",
      "}",
    ]),
    reports: buildFivePropertyReports([1]),
    fixedSource: makeSourceFromLines([
      `type PickOptions<T, K extends keyof T> = { key: K; ${GENERIC_MEMBERS}; isPublic: boolean };`,
      "",
      "export function pick<T, K extends keyof T, Extra>(options: PickOptions<T, K>): Extra | undefined {",
      "  return undefined;",
      "}",
    ]),
    remainingReports: [],
  },
  {
    // `C` needs `B`, whose constraint needs `A`.
    path: "src/genericTransitiveConstraint.ts",
    source: makeSourceFromLines([
      `export function dig<A, B extends keyof A, C extends keyof B>(options: { key: C; ${GENERIC_MEMBERS}; isPublic: boolean }): void {}`,
    ]),
    reports: buildFivePropertyReports([1]),
    fixedSource: makeSourceFromLines([
      `type DigOptions<A, B extends keyof A, C extends keyof B> = { key: C; ${GENERIC_MEMBERS}; isPublic: boolean };`,
      "",
      "export function dig<A, B extends keyof A, C extends keyof B>(options: DigOptions<A, B, C>): void {}",
    ]),
    remainingReports: [],
  },
  {
    // A type alias cannot take `const`, and every use passes `T`.
    path: "src/genericModifiers.ts",
    source: makeSourceFromLines([
      `export function tag<const T extends string = "x">(options: { value: T; ${GENERIC_MEMBERS}; isPublic: boolean }): void {}`,
    ]),
    reports: buildFivePropertyReports([1]),
    fixedSource: makeSourceFromLines([
      `type TagOptions<T extends string> = { value: T; ${GENERIC_MEMBERS}; isPublic: boolean };`,
      "",
      'export function tag<const T extends string = "x">(options: TagOptions<T>): void {}',
    ]),
    remainingReports: [],
  },
];

const COMPONENT_FIXTURES: readonly InlineObjectFixture[] = [
  {
    path: "src/component.tsx",
    source: makeSourceFromLines([
      `export function Person(props: ${FIVE_PROPERTY_TYPE}) {`,
      "  return <div>{props.name}</div>;",
      "}",
    ]),
    reports: buildFivePropertyReports([1]),
    fixedSource: makeSourceFromLines([
      `type Props = ${FIVE_PROPERTY_TYPE};`,
      "",
      "export function Person(props: Props) {",
      "  return <div>{props.name}</div>;",
      "}",
    ]),
    remainingReports: [],
  },
  {
    path: "src/componentDestructured.tsx",
    source: makeSourceFromLines([
      `export function PersonCard({ name }: Readonly<${FIVE_PROPERTY_TYPE}>) {`,
      "  return <p>{name}</p>;",
      "}",
    ]),
    reports: buildFivePropertyReports([1]),
    fixedSource: makeSourceFromLines([
      `type Props = ${FIVE_PROPERTY_TYPE};`,
      "",
      "export function PersonCard({ name }: Readonly<Props>) {",
      "  return <p>{name}</p>;",
      "}",
    ]),
    remainingReports: [],
  },
  {
    path: "src/componentArrow.tsx",
    source: makeSourceFromLines([
      `export const Badge = (props: ${FIVE_PROPERTY_TYPE}) => <b>{props.name}</b>;`,
    ]),
    reports: buildFivePropertyReports([1]),
    fixedSource: makeSourceFromLines([
      `type Props = ${FIVE_PROPERTY_TYPE};`,
      "",
      "export const Badge = (props: Props) => <b>{props.name}</b>;",
    ]),
    remainingReports: [],
  },
  {
    path: "src/genericComponent.tsx",
    source: makeSourceFromLines([
      `export function List<T>(props: { items: T[]; ${GENERIC_MEMBERS}; isOpen: boolean }) {`,
      "  return <ul>{props.label}</ul>;",
      "}",
    ]),
    reports: buildFivePropertyReports([1]),
    fixedSource: makeSourceFromLines([
      `type Props<T> = { items: T[]; ${GENERIC_MEMBERS}; isOpen: boolean };`,
      "",
      "export function List<T>(props: Props<T>) {",
      "  return <ul>{props.label}</ul>;",
      "}",
    ]),
    remainingReports: [],
  },
  {
    path: "src/tsxHelper.tsx",
    source: makeSourceFromLines([
      `export function formatName(options: ${FIVE_PROPERTY_TYPE}): string {`,
      "  return options.name;",
      "}",
    ]),
    reports: buildFivePropertyReports([1]),
    fixedSource: makeSourceFromLines([
      `type FormatNameOptions = ${FIVE_PROPERTY_TYPE};`,
      "",
      "export function formatName(options: FormatNameOptions): string {",
      "  return options.name;",
      "}",
    ]),
    remainingReports: [],
  },
];

/** Fixtures whose function signatures `--fix` names and extracts. */
export const INLINE_TYPE_FIXED_FIXTURES: readonly InlineObjectFixture[] = [
  ...FUNCTION_FIXTURES,
  ...GENERIC_FIXTURES,
  ...COMPONENT_FIXTURES,
];
