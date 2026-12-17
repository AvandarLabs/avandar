import { Linter } from "eslint";
import { expect, it } from "vitest";
import plugin from "../index";
import type { ESLint } from "eslint";

const LinterInstance: Linter = new Linter();
const config: Linter.Config[] = [
  {
    /* oxlint-disable-next-line avandar/no-double-assertion --
       The @oxlint/plugins Plugin type does not overlap ESLint's Plugin */
    plugins: { avandar: plugin as unknown as ESLint.Plugin },
    rules: { "avandar/class-declarations": "error" as const },
  },
];

const EXPECTED_MESSAGE: string = [
  "avlint-ts-041: Use functions and plain objects instead of classes.",
  "This class neither extends an Error nor a class imported from a",
  "third-party package. Rewrite it with functions and plain objects, or keep",
  "it with a reasoned disable when a real constraint needs a class.",
  "See packages/lint/docs/rules/class-declarations.md.",
].join(" ");

function _getReports(source: string): string[] {
  return LinterInstance.verify(source, config).map(({ line, message }) => {
    return `${line}: ${message}`;
  });
}

it.each([
  ["class Store {}", [1]],
  ["export class Store { read() { return 1; } }", [1]],
  ["const Store = class {};", [1]],
  ["export const Store = class Named {};", [1]],
  ['import { Base } from "./base";\nclass Store extends Base {}', [2]],
  ['import { Base } from "../base";\nclass Store extends Base {}', [2]],
  ['import { Base } from "@/lib/base";\nclass Store extends Base {}', [2]],
  ['import { Base } from "$/models/base";\nclass Store extends Base {}', [2]],
  ['import { Base } from "@avandar/utils";\nclass Store extends Base {}', [2]],
  ['import * as base from "./base";\nclass Store extends base.Base {}', [2]],
  ["class Base {}\nclass Store extends Base {}", [1, 2]],
  ["class Store extends Map {}", [1]],
  ["class Store extends ErrorBoundary {}", [1]],
])("reports a class: %s", (source, lines) => {
  expect(_getReports(source)).toEqual(
    lines.map((line) => {
      return `${line}: ${EXPECTED_MESSAGE}`;
    }),
  );
});

it.each([
  "class Denied extends Error {}",
  "class Denied extends TypeError {}",
  "class Denied extends AppError {}",
  "class Denied extends errors.ValidationError {}",
  "const Denied = class extends Error {};",
  'import { AppError } from "./AppError";\nclass Denied extends AppError {}',
  'import { Component } from "react";\nclass Boundary extends Component {}',
  'import React from "react";\nclass Boundary extends React.Component {}',
  'import * as React from "react";\nclass Boundary extends React.Component {}',
  'import { WidgetType } from "@codemirror/view";\nclass Widget extends WidgetType {}',
  'import { Component } from "react";\nconst Boundary = class extends Component {};',
])("does not report an exempt class: %s", (source) => {
  expect(_getReports(source)).toEqual([]);
});

it("reports a class whose import is shadowed by a local binding", () => {
  const source = [
    'import { Component } from "react";',
    "function build(Component) {",
    "  return class extends Component {};",
    "}",
  ].join("\n");
  expect(_getReports(source)).toEqual([`3: ${EXPECTED_MESSAGE}`]);
});

it("suppresses a class under a reasoned disable", () => {
  const source = [
    "// eslint-disable-next-line avandar/class-declarations -- Needs identity",
    "class Store {}",
  ].join("\n");
  expect(_getReports(source)).toEqual([]);
});

function _getReportsWithSources({
  source,
  firstPartySources,
}: {
  source: string;
  firstPartySources: readonly string[];
}): string[] {
  return LinterInstance.verify(source, [
    {
      /* oxlint-disable-next-line avandar/no-double-assertion --
         The @oxlint/plugins Plugin type does not overlap ESLint's Plugin */
      plugins: { avandar: plugin as unknown as ESLint.Plugin },
      rules: {
        "avandar/class-declarations": ["error", { firstPartySources }],
      },
    },
  ]).map(({ line, message }) => {
    return `${line}: ${message}`;
  });
}

const CONFIGURED_SOURCES: readonly string[] = ["@utils", "@ui", "scripts/"];

it.each(["@utils/x", "@ui", "@ui/x", "scripts", "scripts/x", "./base"])(
  "reports a class extending a configured first-party source: %s",
  (importSource) => {
    const source = `import { Base } from "${importSource}";\nclass Store extends Base {}`;
    expect(
      _getReportsWithSources({ source, firstPartySources: CONFIGURED_SOURCES }),
    ).toEqual([`2: ${EXPECTED_MESSAGE}`]);
  },
);

it.each(["@uiw/react-codemirror", "@utilsx", "scriptsx", "@/lib/base"])(
  "does not report a class extending an unconfigured source: %s",
  (importSource) => {
    const source = `import { Base } from "${importSource}";\nclass Store extends Base {}`;
    expect(
      _getReportsWithSources({ source, firstPartySources: CONFIGURED_SOURCES }),
    ).toEqual([]);
  },
);

it("applies the default first-party sources without an option", () => {
  const source = [
    'import { Base } from "@/lib/base";',
    'import { Other } from "@utils/x";',
    "class Store extends Base {}",
    "class Cache extends Other {}",
  ].join("\n");
  expect(_getReports(source)).toEqual([`3: ${EXPECTED_MESSAGE}`]);
});
