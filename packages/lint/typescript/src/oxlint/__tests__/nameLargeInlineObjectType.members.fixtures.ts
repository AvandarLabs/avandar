import {
  buildFivePropertyReports,
  FIVE_PROPERTY_TYPE,
} from "./nameLargeInlineObjectType.fixtures";
import { makeSourceFromLines } from "./OxlintRuleTestHelpers";
import type { InlineObjectFixture } from "./nameLargeInlineObjectType.fixtures";

const VALUE = '{ id: "1", name: "a", age: 1, tags: [], isAdmin: false }';
const MULTILINE_TYPE_LINES = [
  "  id: string;",
  "  name: string;",
  "  age: number;",
  "  tags: string[];",
  "  isAdmin: boolean;",
];

const CLASS_FIXTURES: readonly InlineObjectFixture[] = [
  {
    path: "src/classMethod.ts",
    source: makeSourceFromLines([
      "/** Uploads files. */",
      "export class Uploader {",
      `  send(options: ${FIVE_PROPERTY_TYPE}): void {}`,
      "}",
    ]),
    reports: buildFivePropertyReports([3]),
    fixedSource: makeSourceFromLines([
      `type SendOptions = ${FIVE_PROPERTY_TYPE};`,
      "",
      "/** Uploads files. */",
      "export class Uploader {",
      "  send(options: SendOptions): void {}",
      "}",
    ]),
    remainingReports: [],
  },
  {
    // Every alias for one class goes above it in one edit, so one pass
    // extracts them all. Oxlint still prints the reports whose own edit it
    // skipped as overlapping.
    path: "src/classMembers.ts",
    source: makeSourceFromLines([
      "export abstract class Store {",
      `  #write(options: ${FIVE_PROPERTY_TYPE}): void {}`,
      `  static create = (options: Partial<${FIVE_PROPERTY_TYPE}>): void => {};`,
      `  abstract run(options: Readonly<${FIVE_PROPERTY_TYPE}>): void;`,
      "  async load(): Promise<{",
      ...MULTILINE_TYPE_LINES.map((line) => {
        return `  ${line}`;
      }),
      "  }> {",
      `    return ${VALUE};`,
      "  }",
      "}",
    ]),
    reports: buildFivePropertyReports([2, 3, 4, 5]),
    fixedSource: makeSourceFromLines([
      `type WriteOptions = ${FIVE_PROPERTY_TYPE};`,
      "",
      `type CreateOptions = ${FIVE_PROPERTY_TYPE};`,
      "",
      `type RunOptions = ${FIVE_PROPERTY_TYPE};`,
      "",
      "type LoadResult = {",
      ...MULTILINE_TYPE_LINES,
      "};",
      "",
      "export abstract class Store {",
      "  #write(options: WriteOptions): void {}",
      "  static create = (options: Partial<CreateOptions>): void => {};",
      "  abstract run(options: Readonly<RunOptions>): void;",
      "  async load(): Promise<LoadResult> {",
      `    return ${VALUE};`,
      "  }",
      "}",
    ]),
    remainingReports: buildFivePropertyReports([3, 4, 5]),
    secondPassReports: [],
  },
  {
    path: "src/classGeneric.ts",
    source: makeSourceFromLines([
      "export class Box<T> {",
      "  put<K extends keyof T>(options: { key: K; value: T[K]; label: string; rank: number; isActive: boolean }): void {}",
      "}",
    ]),
    reports: buildFivePropertyReports([2]),
    fixedSource: makeSourceFromLines([
      "type PutOptions<T, K extends keyof T> = { key: K; value: T[K]; label: string; rank: number; isActive: boolean };",
      "",
      "export class Box<T> {",
      "  put<K extends keyof T>(options: PutOptions<T, K>): void {}",
      "}",
    ]),
    remainingReports: [],
  },
  {
    // A class declaration's name means the same class above it.
    path: "src/classSelfReference.ts",
    source: makeSourceFromLines([
      "export class Tree {",
      "  add(options: { parent: Tree; kind: typeof Tree; name: string; rank: number; isActive: boolean }): void {}",
      "}",
    ]),
    reports: buildFivePropertyReports([2]),
    fixedSource: makeSourceFromLines([
      "type AddOptions = { parent: Tree; kind: typeof Tree; name: string; rank: number; isActive: boolean };",
      "",
      "export class Tree {",
      "  add(options: AddOptions): void {}",
      "}",
    ]),
    remainingReports: [],
  },
  {
    // A class body holds members, not statements, so an object in a field
    // gets its alias above the class.
    path: "src/classFieldObject.ts",
    source: makeSourceFromLines([
      "export class Form {",
      "  handlers = {",
      `    submit(options: ${FIVE_PROPERTY_TYPE}): void {},`,
      "  };",
      "}",
    ]),
    reports: buildFivePropertyReports([3]),
    fixedSource: makeSourceFromLines([
      `type SubmitOptions = ${FIVE_PROPERTY_TYPE};`,
      "",
      "export class Form {",
      "  handlers = {",
      "    submit(options: SubmitOptions): void {},",
      "  };",
      "}",
    ]),
    remainingReports: [],
  },
];

const CONSTRUCTOR_FIXTURES: readonly InlineObjectFixture[] = [
  {
    // A constructor's options are the class's options.
    path: "src/constructorOptions.ts",
    source: makeSourceFromLines([
      "export class Store {",
      `  constructor(options: ${FIVE_PROPERTY_TYPE}) {}`,
      "}",
    ]),
    reports: buildFivePropertyReports([2]),
    fixedSource: makeSourceFromLines([
      `type StoreOptions = ${FIVE_PROPERTY_TYPE};`,
      "",
      "export class Store {",
      "  constructor(options: StoreOptions) {}",
      "}",
    ]),
    remainingReports: [],
  },
  {
    // A class expression takes the name of the variable it is assigned to.
    path: "src/constructorParameterProperty.ts",
    source: makeSourceFromLines([
      "export const Cache = class {",
      `  constructor(private readonly options: ${FIVE_PROPERTY_TYPE}) {}`,
      "};",
    ]),
    reports: buildFivePropertyReports([2]),
    fixedSource: makeSourceFromLines([
      `type CacheOptions = ${FIVE_PROPERTY_TYPE};`,
      "",
      "export const Cache = class {",
      "  constructor(private readonly options: CacheOptions) {}",
      "};",
    ]),
    remainingReports: [],
  },
];

const OBJECT_FIXTURES: readonly InlineObjectFixture[] = [
  {
    path: "src/objectMethods.ts",
    source: makeSourceFromLines([
      "export const api = {",
      `  save(options: ${FIVE_PROPERTY_TYPE}): void {},`,
      `  load: (options: ${FIVE_PROPERTY_TYPE}): void => {},`,
      `  "remove": function (options: ${FIVE_PROPERTY_TYPE}): void {},`,
      "};",
    ]),
    reports: buildFivePropertyReports([2, 3, 4]),
    fixedSource: makeSourceFromLines([
      `type SaveOptions = ${FIVE_PROPERTY_TYPE};`,
      "",
      `type LoadOptions = ${FIVE_PROPERTY_TYPE};`,
      "",
      `type RemoveOptions = ${FIVE_PROPERTY_TYPE};`,
      "",
      "export const api = {",
      "  save(options: SaveOptions): void {},",
      "  load: (options: LoadOptions): void => {},",
      '  "remove": function (options: RemoveOptions): void {},',
      "};",
    ]),
    remainingReports: buildFivePropertyReports([3, 4]),
    secondPassReports: [],
  },
  {
    path: "src/objectDefaultExport.ts",
    source: makeSourceFromLines([
      "export default {",
      `  setup(options: ${FIVE_PROPERTY_TYPE}): void {},`,
      "};",
    ]),
    reports: buildFivePropertyReports([2]),
    fixedSource: makeSourceFromLines([
      `type SetupOptions = ${FIVE_PROPERTY_TYPE};`,
      "",
      "export default {",
      "  setup(options: SetupOptions): void {},",
      "};",
    ]),
    remainingReports: [],
  },
  {
    // The enclosing function's type parameter is already in scope there.
    path: "src/objectInFunction.ts",
    source: makeSourceFromLines([
      "export function createApi<T>(): object {",
      "  return {",
      "    save(options: { value: T; name: string; age: number; tags: string[]; isAdmin: boolean }): void {},",
      "  };",
      "}",
    ]),
    reports: buildFivePropertyReports([3]),
    fixedSource: makeSourceFromLines([
      "export function createApi<T>(): object {",
      "  type SaveOptions = { value: T; name: string; age: number; tags: string[]; isAdmin: boolean };",
      "",
      "  return {",
      "    save(options: SaveOptions): void {},",
      "  };",
      "}",
    ]),
    remainingReports: [],
  },
];

const MANUAL_MEMBER_FIXTURES: readonly InlineObjectFixture[] = [
  {
    // An accessor's name says nothing about what its type holds.
    path: "src/accessors.ts",
    source: makeSourceFromLines([
      "export class Account {",
      `  get profile(): ${FIVE_PROPERTY_TYPE} {`,
      `    return ${VALUE};`,
      "  }",
      `  set profile(value: ${FIVE_PROPERTY_TYPE}) {}`,
      "}",
    ]),
    reports: buildFivePropertyReports([2, 5]),
  },
  {
    // An anonymous class gives its constructor's options no name.
    path: "src/anonymousClassConstructor.ts",
    source: makeSourceFromLines([
      "export default class {",
      `  constructor(options: ${FIVE_PROPERTY_TYPE}) {}`,
      "}",
    ]),
    reports: buildFivePropertyReports([2]),
  },
  {
    path: "src/unnamedMembers.ts",
    source: makeSourceFromLines([
      'const key = "save";',
      "export const api = {",
      `  [key](options: ${FIVE_PROPERTY_TYPE}): void {},`,
      `  Render(options: ${FIVE_PROPERTY_TYPE}): void {},`,
      `  get profile(): ${FIVE_PROPERTY_TYPE} {`,
      `    return ${VALUE};`,
      "  },",
      "};",
    ]),
    reports: buildFivePropertyReports([3, 4, 5]),
  },
  {
    // `Props` names the props of the file's component, not of a component
    // stored on an object.
    path: "src/memberComponent.tsx",
    source: makeSourceFromLines([
      "export const Card = {",
      `  Item: (props: ${FIVE_PROPERTY_TYPE}) => <div>{props.name}</div>,`,
      "};",
    ]),
    reports: buildFivePropertyReports([2]),
  },
  {
    // A class expression's own name exists only inside the class.
    path: "src/classExpressionName.ts",
    source: makeSourceFromLines([
      "export const Tree = class Node {",
      "  add(options: { parent: Node; name: string; age: number; rank: number; isActive: boolean }): void {}",
      "};",
    ]),
    reports: buildFivePropertyReports([2]),
  },
  {
    path: "src/duplicateMethods.ts",
    source: makeSourceFromLines([
      "export class Store {",
      `  save(options: ${FIVE_PROPERTY_TYPE}): void {}`,
      "}",
      "export const api = {",
      `  save(options: ${FIVE_PROPERTY_TYPE}): void {},`,
      "};",
    ]),
    reports: buildFivePropertyReports([2, 5]),
  },
  {
    // Above the class, the literal would leave the directive's region.
    path: "src/regionInClass.ts",
    source: makeSourceFromLines([
      "export class Store {",
      "  /* oxlint-disable typescript/no-explicit-any */",
      `  save(options: ${FIVE_PROPERTY_TYPE}): void {}`,
      "}",
    ]),
    reports: buildFivePropertyReports([3]),
  },
  {
    // `this` refers to the instance where it is written, not above the class.
    path: "src/thisType.ts",
    source: makeSourceFromLines([
      "export class Store {",
      "  save(options: { self: this; name: string; age: number; rank: number; isActive: boolean }): void {}",
      "}",
    ]),
    reports: buildFivePropertyReports([2]),
  },
];

/** Fixtures for literals in class and object literal members. */
export const INLINE_TYPE_MEMBER_FIXTURES: readonly InlineObjectFixture[] = [
  ...CLASS_FIXTURES,
  ...CONSTRUCTOR_FIXTURES,
  ...OBJECT_FIXTURES,
  ...MANUAL_MEMBER_FIXTURES,
];
