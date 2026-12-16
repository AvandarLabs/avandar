import {
  describeRuleFixtures,
  makeSourceFromLines,
} from "./OxlintRuleTestHelpers";
import type { RuleFixture } from "./OxlintRuleTestHelpers";

function _buildReport(
  options: Readonly<{ line: number; propertyCount: number }>,
): string {
  return [
    `${options.line}: avlint-ts-029: Name object types that have five or more`,
    `properties. This inline object type has ${options.propertyCount} properties.`,
    "Extract it into a named type alias, such as `Props` for a component's",
    "props or `<Function>Options` for an options object.",
    "See packages/lint/docs/rules/name-large-inline-object-type.md.",
  ].join(" ");
}

const FIVE_PROPERTY_TYPE: string =
  "{ id: string; name: string; age: number; tags: string[]; isAdmin: boolean }";

const REPORTED_FIXTURES: readonly RuleFixture[] = [
  {
    path: "src/parameter.ts",
    source: makeSourceFromLines([
      `export function save(options: ${FIVE_PROPERTY_TYPE}): void {}`,
    ]),
    reports: [_buildReport({ line: 1, propertyCount: 5 })],
  },
  {
    path: "src/readonlyParameter.ts",
    source: makeSourceFromLines([
      `export function save(options: Readonly<${FIVE_PROPERTY_TYPE}>): void {}`,
    ]),
    reports: [_buildReport({ line: 1, propertyCount: 5 })],
  },
  {
    path: "src/returnType.ts",
    source: makeSourceFromLines([
      `export function load(): ${FIVE_PROPERTY_TYPE} {`,
      '  return { id: "1", name: "a", age: 1, tags: [], isAdmin: false };',
      "}",
    ]),
    reports: [_buildReport({ line: 1, propertyCount: 5 })],
  },
  {
    path: "src/variable.ts",
    source: makeSourceFromLines([
      `export const person: ${FIVE_PROPERTY_TYPE} = { id: "1", name: "a", age: 1, tags: [], isAdmin: false };`,
    ]),
    reports: [_buildReport({ line: 1, propertyCount: 5 })],
  },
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
    reports: [_buildReport({ line: 2, propertyCount: 5 })],
  },
  {
    path: "src/assertions.ts",
    source: makeSourceFromLines([
      "declare const input: unknown;",
      `export const cast = input as ${FIVE_PROPERTY_TYPE};`,
      `export const checked = { id: "1", name: "a", age: 1, tags: [], isAdmin: false } satisfies ${FIVE_PROPERTY_TYPE};`,
    ]),
    reports: [
      _buildReport({ line: 2, propertyCount: 5 }),
      _buildReport({ line: 3, propertyCount: 5 }),
    ],
  },
  {
    path: "src/typeArgument.ts",
    source: makeSourceFromLines([
      "declare function create<T>(): T;",
      `export const created = create<${FIVE_PROPERTY_TYPE}>();`,
    ]),
    reports: [_buildReport({ line: 2, propertyCount: 5 })],
  },
  {
    path: "src/functionTypeAnnotation.ts",
    source: makeSourceFromLines([
      `export const handle: (event: ${FIVE_PROPERTY_TYPE}) => void = () => {};`,
    ]),
    reports: [_buildReport({ line: 1, propertyCount: 5 })],
  },
  {
    path: "src/nestedInLarge.ts",
    source: makeSourceFromLines([
      `export function save(options: { a: string; b: string; c: string; d: string; nested: ${FIVE_PROPERTY_TYPE} }): void {}`,
    ]),
    reports: [_buildReport({ line: 1, propertyCount: 5 })],
  },
  {
    path: "src/nestedInSmall.ts",
    source: makeSourceFromLines([
      `export function save(options: { nested: ${FIVE_PROPERTY_TYPE} }): void {}`,
    ]),
    reports: [_buildReport({ line: 1, propertyCount: 5 })],
  },
  {
    path: "src/typeConstraint.ts",
    source: makeSourceFromLines([
      `export function save<T extends ${FIVE_PROPERTY_TYPE}>(value: T): T {`,
      "  return value;",
      "}",
    ]),
    reports: [_buildReport({ line: 1, propertyCount: 5 })],
  },
];

const ACCEPTED_FIXTURES: readonly RuleFixture[] = [
  {
    path: "src/threeProperties.ts",
    source: makeSourceFromLines([
      "export function save(options: { id: string; name: string; age: number }): void {}",
    ]),
    reports: [],
  },
  {
    path: "src/fourProperties.ts",
    source: makeSourceFromLines([
      "export function save(",
      "  options: { id: string; name: string; age: number; tags: string[] },",
      "): void {}",
    ]),
    reports: [],
  },
  {
    path: "src/indexSignature.ts",
    source: makeSourceFromLines([
      "export function save(",
      "  options: { a: string; b: string; c: string; d: string; [key: string]: string },",
      "): void {}",
    ]),
    reports: [],
  },
  {
    path: "src/namedTypes.ts",
    source: makeSourceFromLines([
      `export type Person = ${FIVE_PROPERTY_TYPE};`,
      `export type Wrapped = Readonly<${FIVE_PROPERTY_TYPE}>;`,
      `export type Outer = { inner: ${FIVE_PROPERTY_TYPE} };`,
      `export type Event = ${FIVE_PROPERTY_TYPE} | { kind: "b" };`,
      `export type Handler = (event: ${FIVE_PROPERTY_TYPE}) => void;`,
      `export interface Holder { value: ${FIVE_PROPERTY_TYPE} }`,
      "export function local(): void {",
      `  type Local = ${FIVE_PROPERTY_TYPE};`,
      "  console.log({} as Local);",
      "}",
    ]),
    reports: [],
  },
  {
    path: "src/declared.ts",
    source: makeSourceFromLines([
      `export declare function external(options: ${FIVE_PROPERTY_TYPE}): void;`,
      `export declare const settings: ${FIVE_PROPERTY_TYPE};`,
      'declare module "external" {',
      `  export function inner(options: ${FIVE_PROPERTY_TYPE}): void;`,
      "}",
    ]),
    reports: [],
  },
  {
    path: "src/declaredClass.ts",
    source: makeSourceFromLines([
      "export declare class Uploader {",
      `  send(options: ${FIVE_PROPERTY_TYPE}): void;`,
      `  config: ${FIVE_PROPERTY_TYPE};`,
      "}",
    ]),
    reports: [],
  },
  {
    path: "src/declarations.d.ts",
    source: makeSourceFromLines([
      `export function save(options: ${FIVE_PROPERTY_TYPE}): void;`,
    ]),
    reports: [],
  },
];

describeRuleFixtures({
  ruleName: "name-large-inline-object-type",
  pageName: "name-large-inline-object-type",
  fixtures: [...REPORTED_FIXTURES, ...ACCEPTED_FIXTURES],
});
