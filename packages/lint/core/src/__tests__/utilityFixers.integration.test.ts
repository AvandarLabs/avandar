import { readFileSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";
import { runProcess } from "./runProcess";
import {
  PROOF_IMPORT,
  ROOT,
  SAFE,
  SOURCES,
  createUtilityRepository,
  evaluateUtilitySource as _evaluate,
  fixUtilitySource as _fix,
  getUtilityTypeDiagnosticsFromSource as _getTypeDiagnostics,
} from "./utilityFixers.fixtures";

it.each(["ts", "tsx", "js", "jsx"])(
  "composes all utility repairs in the actual root engine for %s",
  async (extension) => {
    const typed = ["ts", "tsx"].includes(extension);
    const params = typed
      ? "first: number | undefined, second: number | undefined"
      : "first, second";
    const arrayType = typed ? ": number[]" : "";
    const objectType = typed ? ": { count: number }" : "";
    const source = [
      PROOF_IMPORT,
      "export const mapped = [{ id: 1 }].map(function(row) {",
      "  return row.id;",
      "});",
      `export function build(\n  ${params.replace(", ", ",\n  ")},\n)${arrayType} {`,
      `  const result${arrayType} = [];`,
      "  if (first !== undefined) {\n  result.push(first);\n}",
      "  if (second !== undefined) {\n  result.push(second);\n}",
      "  return result;",
      "}",
      `export function create()${objectType} {`,
      "  const result = { count: 0 };",
      "  result.count = 2;",
      "  return result;",
      "}",
    ].join("\n");
    const { fixed } = await _fix({
      source: source,
      extension: extension,
      root: true,
    });
    expect(fixed).toContain('.map(prop("id"))');
    expect(fixed.includes("return [first, second].filter(isDefined);")).toBe(
      typed,
    );
    expect(fixed).toContain("return { count: 2 };");
  },
);

it.each(SAFE)(
  "keeps %s independently disabled",
  async (_ruleId, capability, name) => {
    const index = SAFE.findIndex((entry) => {
      return entry[1] === capability;
    });
    const source = SOURCES[index]!;
    expect(
      (
        await _fix({
          source: source,
          extension: "ts",
          root: false,
          disabled: name,
        })
      ).fixed,
    ).toBe(source);
  },
);

it.each([
  'import * as utilities from "@avandar/utils";',
  'import "@avandar/utils";',
  'import { prop as pick } from "@avandar/utils";',
])(
  "preserves root import behavior and idempotence: %s",
  async (declaration) => {
    const source = `${declaration}\nexport const mapped = [{ id: 1 }].map(function(row) {\n  return row.id;\n});`;
    expect(
      (await _fix({ source: source, extension: "ts", root: true })).fixed,
    ).not.toBe(source);
  },
);

it.each([true, false])(
  "adds a missing import beside an existing-helper root repair, enabled %s",
  async (enabled) => {
    const source = [
      'import { isDefined } from "@avandar/utils";',
      "export const mapped = [{ id: 1 }].map(function(row) {",
      "  return row.id;",
      "});",
      "export function build(",
      "  first: number | undefined,",
      "  second: number | undefined,",
      "): number[] {",
      "  const values: number[] = [];",
      "  if (first !== undefined) {",
      "    values.push(first);",
      "  }",
      "  if (second !== undefined) {",
      "    values.push(second);",
      "  }",
      "  return values;",
      "}",
    ].join("\n");
    const fixed = (
      await _fix({
        source: source,
        extension: "ts",
        root: true,
        disabled: enabled ? undefined : "optional-array-candidates",
      })
    ).fixed;
    expect(fixed).toContain(
      'import { isDefined, prop } from "@avandar/utils";',
    );
    expect(fixed).toContain('.map(prop("id"))');
    expect(fixed.includes("return [first, second].filter(isDefined);")).toBe(
      enabled,
    );
  },
);

it("adds a runtime import beside a native type-import repair", async () => {
  const source = [
    'import { Empty } from "@avandar/utils";',
    "",
    "export type Blank = Empty<string>;",
    "export const mapped = [{ id: 1 }].map(function(row) {",
    "  return row.id;",
    "});",
  ].join("\n");
  const fixed = (await _fix({ source: source, extension: "ts", root: true }))
    .fixed;
  expect(fixed).toContain('import type { Empty } from "@avandar/utils";');
  expect(fixed).toContain('import { prop } from "@avandar/utils";');
  expect(fixed).toContain('.map(prop("id"))');
});

it.each(["export type { Empty };", "export { type Empty };"])(
  "adds a separate runtime import beside a type-only re-export: %s",
  async (reExport) => {
    const source = [
      'import { Empty } from "@avandar/utils";',
      reExport,
      "export const mapped = [{ id: 1 }].map((row) => {",
      "  return row.id;",
      "});",
    ].join("\n");
    const fixed = (await _fix({ source: source, extension: "ts", root: true }))
      .fixed;
    expect(fixed).toContain('import type { Empty } from "@avandar/utils";');
    expect(fixed).toContain('import { prop } from "@avandar/utils";');
    expect(fixed).toContain('.map(prop("id"))');
    expect(await _getTypeDiagnostics({ source: fixed })).toEqual({
      status: 0,
      diagnostics: "",
    });
  },
);

it("does not bind a callback to a helper that is only re-exported as a type", async () => {
  const source = [
    'import { prop } from "@avandar/utils";',
    "export type { prop };",
    "export const mapped = [{ id: 1 }].map((row) => {",
    "  return row.id;",
    "});",
  ].join("\n");
  const directory = createUtilityRepository({ extension: "ts", source });
  const result = await runProcess(
    join(ROOT, "node_modules/.bin/oxlint"),
    ["--fix", "src/reviewed.ts"],
    { cwd: directory },
  );
  const fixed = readFileSync(join(directory, "src/reviewed.ts"), "utf8");
  expect(result.error).toBeUndefined();
  expect(fixed).toContain('import type { prop } from "@avandar/utils";');
  expect(fixed).not.toContain('.map(prop("id"))');
  expect(await _getTypeDiagnostics({ source: fixed })).toEqual({
    status: 0,
    diagnostics: "",
  });
});

it("keeps constructed object lines within the real root line limit", async () => {
  const source = [
    "export function build(): Record<string, number> {",
    "  const values = { first: 0, second: 0, third: 0, fourth: 0 };",
    "  values.first = 1000000000;",
    "  values.second = 1000000000;",
    "  values.third = 1000000000;",
    "  values.fourth = 1000000000;",
    "  return values;",
    "}",
  ].join("\n");
  expect(
    (await _fix({ source: source, extension: "ts", root: true })).fixed,
  ).not.toBe(source);
});

it("preserves literal-row map and strict-equality results with actual helpers", async () => {
  const source = `${PROOF_IMPORT}${[
    "export function read() {",
    "  return {",
    '    mapped: [{ id: null }, { id: 0 }, { id: false }, { id: "" }]',
    "      .map(function(row) { return row.id; }),",
    '    filtered: [{ id: 0 }, { id: "0" }, { id: false }]',
    "      .filter(function(row) { return row.id === 0; }),",
    "  };",
    "}",
  ].join("\n")}`;
  const fixed = (await _fix({ source: source })).fixed;
  expect(fixed).not.toBe(source);
  expect(_evaluate({ source: fixed }).read!()).toEqual(
    _evaluate({ source: source }).read!(),
  );
});

it.each(["let", "var"])(
  "composes %s normalization with object construction in one root pass",
  async (kind) => {
    const source = [
      "export function build(): { count: number } {",
      `  ${kind} values = { count: 0 };`,
      "  values.count = 2;",
      "  return values;",
      "}",
    ].join("\n");
    expect(
      (await _fix({ source: source, extension: "ts", root: true })).fixed,
    ).toContain("return { count: 2 };");
    const disabled = (
      await _fix({
        source: source,
        extension: "ts",
        root: true,
        disabled: "straight-line-object-construction",
      })
    ).fixed;
    expect(disabled).toContain("const values = { count: 0 };");
    expect(disabled).toContain("values.count = 2;");
  },
);

it.each(["", ": (number | undefined)[]", ": any[]", ": unknown[]"])(
  "keeps unsupported evolving or narrowing array annotations unchanged: %s",
  async (annotation) => {
    const source = [
      'import { isDefined } from "@avandar/utils";',
      "",
      "export function build(first: number | undefined) {",
      `  const values${annotation} = [];`,
      "  if (first !== undefined) {",
      "    values.push(first);",
      "  }",
      "  return values;",
      "}",
    ].join("\n");
    expect((await _fix({ source: source })).fixed).toBe(source);
  },
);

it.each([
  "(number | string | null | false)[]",
  "Array<number | string | null | false>",
])(
  "preserves inferred primitive-union returns and native annotation repair for %s",
  async (annotation) => {
    const source = [
      'import { isDefined } from "@avandar/utils";',
      "",
      "function build(first: number | string | null | false | undefined) {",
      `  const values: ${annotation} = [];`,
      "  if (first !== undefined) {",
      "    values.push(first);",
      "  }",
      "  return values;",
      "}",
      "export const response: (number | string | null | false)[] = build(1);",
      'response.push("allowed");',
      "response.push(false);",
    ].join("\n");
    expect(await _getTypeDiagnostics({ source: source })).toEqual({
      status: 0,
      diagnostics: "",
    });
    const fixed = (await _fix({ source: source, extension: "ts", root: true }))
      .fixed;
    expect(fixed).toContain("return first !== undefined ? [first] : [];");
    expect(await _getTypeDiagnostics({ source: fixed })).toEqual({
      status: 0,
      diagnostics: "",
    });
  },
);

it.each([
  [undefined, undefined, []],
  [undefined, null, [null]],
  [0, false, [0, false, 0]],
  ["", 2, ["", 2, ""]],
  [3, 4, [3, 4, 3]],
  [null, null, [null, null, null]],
  [[], [1], [[], [1], []]],
])(
  "retains repeated candidates and ordinary iterator order for %s %s",
  async (first, second, expected) => {
    const source = SOURCES[3]!.replace(
      "return result;",
      "if (first !== undefined) {\n result.push(first);\n} return result;",
    );
    const fixed = (await _fix({ source: source })).fixed;
    expect(fixed).not.toBe(source);
    expect(_evaluate({ source: source }).build!(first, second)).toEqual(
      expected,
    );
    expect(_evaluate({ source: fixed }).build!(first, second)).toEqual(
      expected,
    );
  },
);
