import type { GuidedFixture } from "./nativeGuidedRules.fixtures";

const OBJECT_TYPE_STYLE_CODE = "avandar(object-type-style)";

function _createReportedInterfaceFixtures(): GuidedFixture[] {
  return [
    {
      path: "src/objectTypeStyle/plain.ts",
      source: [
        "interface Point {",
        "  x: number;",
        "}",
        "",
        "const point: Point = { x: 1 };",
        "console.log(point);",
        "",
      ].join("\n"),
      codes: [OBJECT_TYPE_STYLE_CODE],
    },
    {
      path: "src/objectTypeStyle/exported.ts",
      source: [
        "/** A point on a plane. */",
        "export interface Point {",
        "  x: number;",
        "}",
        "",
      ].join("\n"),
      codes: [OBJECT_TYPE_STYLE_CODE],
    },
    {
      path: "src/objectTypeStyle/extended.ts",
      source: [
        "interface Entity {",
        "  id: string;",
        "}",
        "",
        "interface Person extends Entity {",
        "  name: string;",
        "}",
        "",
        "const person: Person = { id: 'a', name: 'b' };",
        "console.log(person);",
        "",
      ].join("\n"),
      codes: [OBJECT_TYPE_STYLE_CODE, OBJECT_TYPE_STYLE_CODE],
    },
  ];
}

function _createDeclarationFileFixtures(): GuidedFixture[] {
  return [
    {
      path: "src/objectTypeStyle/ambient.d.ts",
      source: "interface Window {\n  fixture: number;\n}\n",
      codes: [],
    },
    {
      path: "src/objectTypeStyle/ambient.d.mts",
      source: "interface Window {\n  fixture: number;\n}\n",
      codes: [],
    },
  ];
}

function _createDeclaredBlockFixtures(): GuidedFixture[] {
  return [
    {
      path: "src/objectTypeStyle/declaredModules.ts",
      source: [
        'declare module "fixture-library" {',
        "  /** Options the library reads. */",
        "  export interface Options {",
        "    size: number;",
        "  }",
        "}",
        "",
        "declare global {",
        "  interface Window {",
        "    fixture: number;",
        "  }",
        "}",
        "",
        "export {};",
        "",
      ].join("\n"),
      codes: [],
    },
    {
      path: "src/objectTypeStyle/declaredNamespace.ts",
      source: [
        "declare namespace Fixture {",
        "  interface Options {",
        "    size: number;",
        "  }",
        "}",
        "",
        "const options: Fixture.Options = { size: 1 };",
        "console.log(options);",
        "",
      ].join("\n"),
      codes: ["typescript(no-namespace)"],
    },
  ];
}

/*
 * A type literal cannot use `this` at any depth, while an interface member
 * can, including inside a function type, so either use keeps the interface.
 */
function _createThisTypeFixtures(): GuidedFixture[] {
  return [
    {
      path: "src/objectTypeStyle/thisMember.ts",
      source: [
        "interface Builder {",
        "  add(value: number): this;",
        "}",
        "",
        "declare const builder: Builder;",
        "console.log(builder.add(1));",
        "",
      ].join("\n"),
      codes: [],
    },
    {
      path: "src/objectTypeStyle/thisInFunctionType.ts",
      source: [
        "interface Chain {",
        "  then: (step: (current: this) => void) => void;",
        "}",
        "",
        "declare const chain: Chain;",
        "chain.then(console.log);",
        "",
      ].join("\n"),
      codes: [],
    },
  ];
}

function _createImplementedInterfaceFixtures(): GuidedFixture[] {
  return [
    {
      path: "src/objectTypeStyle/implemented.ts",
      source: [
        "/** Throws when a value is missing. */",
        "export class MissingError extends Error implements Described {",
        "  /** Returns the missing-value error message. */",
        "  describe(): string {",
        "    return this.message;",
        "  }",
        "}",
        "",
        "interface Described {",
        "  describe(): string;",
        "}",
        "",
      ].join("\n"),
      codes: [],
    },
  ];
}

function _createQualifiedImplementsFixtures(): GuidedFixture[] {
  return [
    {
      path: "src/objectTypeStyle/implementedQualified.ts",
      source: [
        "/** Contracts errors fulfil. */",
        "export namespace Contracts {",
        "  /** Describes itself. */",
        "  export interface Described {",
        "    describe(): string;",
        "  }",
        "}",
        "",
        "/** Throws when a value is missing. */",
        "export class MissingError",
        "  extends Error",
        "  implements Contracts.Described",
        "{",
        "  /** Returns the missing-value error message. */",
        "  describe(): string {",
        "    return this.message;",
        "  }",
        "}",
        "",
      ].join("\n"),
      codes: ["typescript(no-namespace)"],
    },
  ];
}

function _createClassExpressionFixtures(): GuidedFixture[] {
  return [
    {
      path: "src/objectTypeStyle/implementedByExpression.ts",
      source: [
        "/** Holds one value. */",
        "export interface Box<T> {",
        "  /** Returns the value held by the box. */",
        "  get(): T;",
        "}",
        "",
        "/** Holds the number one. */",
        "export const Store = class implements Box<number> {",
        "  get(): number {",
        "    return 1;",
        "  }",
        "};",
        "",
      ].join("\n"),
      codes: ["avandar(class-declarations)"],
    },
  ];
}

function _createDisabledInterfaceFixture(): GuidedFixture {
  return {
    path: "src/objectTypeStyle/disabled.ts",
    source: [
      "// oxlint-disable-next-line avandar/object-type-style -- Merged declaration",
      "interface Registry {",
      "  size: number;",
      "}",
      "",
      "const registry: Registry = { size: 1 };",
      "console.log(registry);",
      "",
    ].join("\n"),
    codes: [],
  };
}

/**
 * Builds TypeScript fixtures for `avandar/object-type-style`: plain,
 * exported and extending interfaces, which are reported; interfaces in
 * declaration files, `declare module`, `declare global` and
 * `declare namespace` blocks, interfaces using the polymorphic `this` type
 * and interfaces a class declaration or class expression in the same file
 * implements, by plain, qualified or generic name, which are not; and a
 * reasoned disable.
 */
export function createObjectTypeStyleFixtures(): GuidedFixture[] {
  return [
    ..._createReportedInterfaceFixtures(),
    ..._createDeclarationFileFixtures(),
    ..._createDeclaredBlockFixtures(),
    ..._createThisTypeFixtures(),
    ..._createImplementedInterfaceFixtures(),
    ..._createQualifiedImplementsFixtures(),
    ..._createClassExpressionFixtures(),
    _createDisabledInterfaceFixture(),
  ];
}
