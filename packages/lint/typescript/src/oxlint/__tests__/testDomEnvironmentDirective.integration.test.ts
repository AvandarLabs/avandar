import { Linter } from "eslint";
import { expect, it } from "vitest";
import plugin from "../index";
import type { ESLint } from "eslint";

const DIRECTIVE = "// @vitest-environment happy-dom";
const TEST_FILENAME = "src/components/Thing/Thing.test.ts";
const LinterInstance: Linter = new Linter();
const config: Linter.Config[] = [
  {
    files: ["**/*.ts", "**/*.tsx"],
    /* oxlint-disable-next-line avandar/no-double-assertion --
       The plugin is typed with @oxlint/plugins, whose rule metadata is not the
       ESLint RuleDefinition that Linter expects, so TypeScript cannot relate
       the two plugin types. */
    plugins: { avandar: plugin as unknown as ESLint.Plugin },
    rules: { "avandar/test-dom-environment-directive": "error" as const },
  },
];

function _getMessages({
  source,
  filename = TEST_FILENAME,
}: {
  source: string;
  filename?: string;
}): string[] {
  return LinterInstance.verify(source, config, { filename }).map(
    ({ message }) => {
      return message;
    },
  );
}

function _fix({
  source,
  filename = TEST_FILENAME,
}: {
  source: string;
  filename?: string;
}): string {
  return LinterInstance.verifyAndFix(source, config, { filename }).output;
}

it.each([
  "document.body.innerHTML = '';",
  "window.localStorage.clear();",
  "localStorage.setItem('a', 'b');",
  "const node = new DOMParser().parseFromString('', 'text/html');",
  "const el = document.createElement('div'); consume(el instanceof HTMLElement);",
])("reports a .ts test that uses a DOM global: %s", (body) => {
  const source = `import { it } from "vitest";\n${body}\n`;
  expect(_getMessages({ source })).toHaveLength(1);
  expect(_fix({ source })).toBe(`${DIRECTIVE}\n${source}`);
});

it("inserts the directive above a leading comment", () => {
  const source = "// Covers the scroll helper.\ndocument.title = 'x';\n";
  expect(_fix({ source })).toBe(`${DIRECTIVE}\n${source}`);
});

it.each([
  `${DIRECTIVE}\ndocument.title = 'x';\n`,
  "// @vitest-environment jsdom\ndocument.title = 'x';\n",
  "/** @vitest-environment happy-dom */\ndocument.title = 'x';\n",
  "const document = { title: '' }; document.title = 'x';",
  "function read(window) { return window.name; }",
  "const isBrowser = typeof window !== 'undefined';",
  "consume(globalThis.process);",
])("ignores a file that needs no directive: %s", (source) => {
  expect(_getMessages({ source })).toEqual([]);
});

it.each([
  "src/components/Thing/Thing.test.tsx",
  "src/components/Thing/Thing.ts",
  "tests/e2e/thing.spec.ts",
  "apps/desktop/src/Thing.test.ts",
  "packages/web/Thing.test.ts",
])("ignores a file outside the frontend .ts test scope: %s", (filename) => {
  expect(_getMessages({ source: "document.title = 'x';", filename })).toEqual(
    [],
  );
});
