import { makeSourceFromLines } from "./OxlintRuleTestHelpers";
import type { RuleFixture } from "./OxlintRuleTestHelpers";

/** Builds the expected diagnostic for an inline type at the given line. */
export function buildInlineObjectTypeReport(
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

type InlineObjectFixture = RuleFixture &
  Readonly<{ fixedSource?: string; remainingReports?: readonly string[] }>;

const REPORTED_FIXTURES: readonly InlineObjectFixture[] = [
  {
    path: "src/parameter.ts",
    source: makeSourceFromLines([
      `export function save(options: ${FIVE_PROPERTY_TYPE}): void {}`,
    ]),
    fixedSource: makeSourceFromLines([
      `type SaveOptions = ${FIVE_PROPERTY_TYPE};`,
      "",
      "export function save(options: SaveOptions): void {}",
    ]),
    remainingReports: [],
    reports: [buildInlineObjectTypeReport({ line: 1, propertyCount: 5 })],
  },
  {
    path: "src/readonlyParameter.ts",
    source: makeSourceFromLines([
      `export function save(options: Readonly<${FIVE_PROPERTY_TYPE}>): void {}`,
    ]),
    fixedSource: makeSourceFromLines([
      `type SaveOptions = ${FIVE_PROPERTY_TYPE};`,
      "",
      "export function save(options: Readonly<SaveOptions>): void {}",
    ]),
    remainingReports: [],
    reports: [buildInlineObjectTypeReport({ line: 1, propertyCount: 5 })],
  },
  {
    path: "src/returnType.ts",
    source: makeSourceFromLines([
      `export function load(): ${FIVE_PROPERTY_TYPE} {`,
      '  return { id: "1", name: "a", age: 1, tags: [], isAdmin: false };',
      "}",
    ]),
    fixedSource: makeSourceFromLines([
      `type LoadResult = ${FIVE_PROPERTY_TYPE};`,
      "",
      "export function load(): LoadResult {",
      '  return { id: "1", name: "a", age: 1, tags: [], isAdmin: false };',
      "}",
    ]),
    remainingReports: [],
    reports: [buildInlineObjectTypeReport({ line: 1, propertyCount: 5 })],
  },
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
    reports: [
      buildInlineObjectTypeReport({ line: 2, propertyCount: 5 }),
      buildInlineObjectTypeReport({ line: 10, propertyCount: 5 }),
    ],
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
    remainingReports: [
      buildInlineObjectTypeReport({ line: 10, propertyCount: 5 }),
    ],
  },
  {
    path: "src/independentFunctions.ts",
    source: makeSourceFromLines([
      `export function save({ id }: Readonly<${FIVE_PROPERTY_TYPE}>): string {`,
      "  return id;",
      "}",
      "",
      `export function load(): ${FIVE_PROPERTY_TYPE} {`,
      '  return { id: "1", name: "a", age: 1, tags: [], isAdmin: false };',
      "}",
    ]),
    reports: [
      buildInlineObjectTypeReport({ line: 1, propertyCount: 5 }),
      buildInlineObjectTypeReport({ line: 5, propertyCount: 5 }),
    ],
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
      '  return { id: "1", name: "a", age: 1, tags: [], isAdmin: false };',
      "}",
    ]),
    remainingReports: [],
  },
  {
    path: "src/competing.ts",
    source: makeSourceFromLines([
      `export function save(options: ${FIVE_PROPERTY_TYPE}): ${FIVE_PROPERTY_TYPE} {`,
      "  return options;",
      "}",
    ]),
    reports: [
      buildInlineObjectTypeReport({ line: 1, propertyCount: 5 }),
      buildInlineObjectTypeReport({ line: 1, propertyCount: 5 }),
    ],
  },
  {
    path: "src/conflictingBinding.ts",
    source: makeSourceFromLines([
      "type SaveOptions = never;",
      `export function save(options: ${FIVE_PROPERTY_TYPE}): void {}`,
    ]),
    reports: [buildInlineObjectTypeReport({ line: 2, propertyCount: 5 })],
  },
  {
    path: "src/unresolvedReference.ts",
    source: makeSourceFromLines([
      "export type Existing = \\u0053aveOptions;",
      `export function save(options: ${FIVE_PROPERTY_TYPE}): void {}`,
    ]),
    reports: [buildInlineObjectTypeReport({ line: 2, propertyCount: 5 })],
  },
  {
    path: "src/shadowing.ts",
    source: makeSourceFromLines([
      `export function save(options: ${FIVE_PROPERTY_TYPE}): void {`,
      "  type SaveOptions = never;",
      "}",
    ]),
    reports: [buildInlineObjectTypeReport({ line: 1, propertyCount: 5 })],
  },
  {
    path: "src/genericCapture.ts",
    source: makeSourceFromLines([
      "export function save<T>(options: { a: T; b: string; c: string; d: string; e: string }): void {}",
    ]),
    reports: [buildInlineObjectTypeReport({ line: 1, propertyCount: 5 })],
  },
  {
    path: "src/valueCapture.ts",
    source: makeSourceFromLines([
      "export function save(id: string): { a: typeof id; b: string; c: string; d: string; e: string } {",
      '  return { a: id, b: "", c: "", d: "", e: "" };',
      "}",
    ]),
    reports: [buildInlineObjectTypeReport({ line: 1, propertyCount: 5 })],
  },
  {
    path: "src/infer.ts",
    source: makeSourceFromLines([
      "export function save(): unknown extends { a: infer A; b: string; c: string; d: string; e: string } ? A : never {",
      '  throw new Error("missing");',
      "}",
    ]),
    reports: [buildInlineObjectTypeReport({ line: 1, propertyCount: 5 })],
  },
  {
    path: "src/overload.ts",
    source: makeSourceFromLines([
      "export function save(options: unknown): void;",
      `export function save(options: ${FIVE_PROPERTY_TYPE}): void {}`,
    ]),
    reports: [buildInlineObjectTypeReport({ line: 2, propertyCount: 5 })],
  },
  {
    path: "src/directive.ts",
    source: makeSourceFromLines([
      "// @ts-expect-error intentionally malformed",
      `export function save(options: ${FIVE_PROPERTY_TYPE}): Missing {}`,
    ]),
    reports: [buildInlineObjectTypeReport({ line: 2, propertyCount: 5 })],
  },
  {
    path: "src/memberDirective.ts",
    source: makeSourceFromLines([
      "export function save(options: {",
      "  // oxlint-disable-next-line typescript/no-redundant-type-constituents",
      "  name: string | string;",
      "  a: string; b: string; c: string; d: string;",
      "}): void {}",
    ]),
    reports: [buildInlineObjectTypeReport({ line: 1, propertyCount: 5 })],
  },
  {
    path: "src/component.tsx",
    source: makeSourceFromLines([
      `export function Person(props: ${FIVE_PROPERTY_TYPE}) {`,
      "  return <div>{props.name}</div>;",
      "}",
    ]),
    reports: [buildInlineObjectTypeReport({ line: 1, propertyCount: 5 })],
  },
  {
    path: "src/script.ts",
    source: makeSourceFromLines([
      `function save(options: ${FIVE_PROPERTY_TYPE}): void {}`,
    ]),
    reports: [buildInlineObjectTypeReport({ line: 1, propertyCount: 5 })],
  },
  {
    path: "src/variable.ts",
    source: makeSourceFromLines([
      `export const person: ${FIVE_PROPERTY_TYPE} = { id: "1", name: "a", age: 1, tags: [], isAdmin: false };`,
    ]),
    reports: [buildInlineObjectTypeReport({ line: 1, propertyCount: 5 })],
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
    reports: [buildInlineObjectTypeReport({ line: 2, propertyCount: 5 })],
  },
  {
    path: "src/assertions.ts",
    source: makeSourceFromLines([
      "declare const input: unknown;",
      `export const cast = input as ${FIVE_PROPERTY_TYPE};`,
      `export const checked = { id: "1", name: "a", age: 1, tags: [], isAdmin: false } satisfies ${FIVE_PROPERTY_TYPE};`,
    ]),
    reports: [
      buildInlineObjectTypeReport({ line: 2, propertyCount: 5 }),
      buildInlineObjectTypeReport({ line: 3, propertyCount: 5 }),
    ],
  },
  {
    path: "src/typeArgument.ts",
    source: makeSourceFromLines([
      "declare function create<T>(): T;",
      `export const created = create<${FIVE_PROPERTY_TYPE}>();`,
    ]),
    reports: [buildInlineObjectTypeReport({ line: 2, propertyCount: 5 })],
  },
  {
    path: "src/functionTypeAnnotation.ts",
    source: makeSourceFromLines([
      `export const handle: (event: ${FIVE_PROPERTY_TYPE}) => void = () => {};`,
    ]),
    reports: [buildInlineObjectTypeReport({ line: 1, propertyCount: 5 })],
  },
  {
    path: "src/nestedInLarge.ts",
    source: makeSourceFromLines([
      `export function save(options: { a: string; b: string; c: string; d: string; nested: ${FIVE_PROPERTY_TYPE} }): void {}`,
    ]),
    reports: [buildInlineObjectTypeReport({ line: 1, propertyCount: 5 })],
  },
  {
    path: "src/nestedInSmall.ts",
    source: makeSourceFromLines([
      `export function save(options: { nested: ${FIVE_PROPERTY_TYPE} }): void {}`,
    ]),
    reports: [buildInlineObjectTypeReport({ line: 1, propertyCount: 5 })],
  },
  {
    path: "src/typeConstraint.ts",
    source: makeSourceFromLines([
      `export function save<T extends ${FIVE_PROPERTY_TYPE}>(value: T): T {`,
      "  return value;",
      "}",
    ]),
    reports: [buildInlineObjectTypeReport({ line: 1, propertyCount: 5 })],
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

/** Source and expected Oxlint results for the rule integration tests. */
export const INLINE_OBJECT_TYPE_FIXTURES: readonly InlineObjectFixture[] = [
  ...REPORTED_FIXTURES,
  ...ACCEPTED_FIXTURES,
];
