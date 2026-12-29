import { Linter } from "eslint";
import { expect, it } from "vitest";
import plugin from "../index";
import type { ESLint } from "eslint";

const LinterInstance: Linter = new Linter();
const config: Linter.Config[] = [
  {
    plugins: {
      /* oxlint-disable-next-line avandar/no-double-assertion --
         The Oxlint plugin type (`@oxlint/plugins` Plugin) and ESLint.Plugin
         disagree on the rule `meta.fixable` value (`null`), so a single
         `as ESLint.Plugin` is rejected as not sufficiently overlapping. */
      avandar: plugin as unknown as ESLint.Plugin,
    },
    languageOptions: { parserOptions: { ecmaFeatures: { jsx: true } } },
    rules: { "avandar/handler-names": "error" as const },
  },
];

function _buildExpectedMessage(name: string): string {
  return [
    "avlint-ts-021: Name event handlers with an on prefix, not handle.",
    `\`${name}\` starts with handle.`,
    "Rename it to start with on, such as onClick for handleClick.",
    "See packages/lint/docs/rules/handler-names.md.",
  ].join(" ");
}

function _getReports(source: string): string[] {
  return LinterInstance.verify(source, config).map(
    ({ line, column, message }) => {
      return `${line}:${column}: ${message}`;
    },
  );
}

it.each([
  ["const handleClick = () => {};", "1:7", "handleClick"],
  ["let handleSubmit;", "1:5", "handleSubmit"],
  ["var handleX = function () {};", "1:5", "handleX"],
  ["function handleSubmit() {}", "1:10", "handleSubmit"],
  ["export function handleChange() {}", "1:17", "handleChange"],
  ["const { handleClick } = props;", "1:9", "handleClick"],
  ["const { onClick: handleClick } = props;", "1:18", "handleClick"],
  ["const [handleOpen] = pair;", "1:8", "handleOpen"],
  ["const { ...handleRest } = props;", "1:12", "handleRest"],
  ["for (const handleRow of rows) {}", "1:12", "handleRow"],
  ["const _handleClick = () => {};", "1:7", "_handleClick"],
  ["function _handleClick() {}", "1:10", "_handleClick"],
  ["const __handleClick = () => {};", "1:7", "__handleClick"],
])("reports a handler binding: %s", (source, position, name) => {
  expect(_getReports(source)).toEqual([
    `${position}: ${_buildExpectedMessage(name)}`,
  ]);
});

it("reports each destructured handler", () => {
  expect(_getReports("const [handleOpen, handleClose] = pair;")).toEqual([
    `1:8: ${_buildExpectedMessage("handleOpen")}`,
    `1:20: ${_buildExpectedMessage("handleClose")}`,
  ]);
});

it.each([
  "const onClick = () => {};",
  "function onSubmit() {}",
  "const handler = () => {};",
  "const _handler = () => {};",
  "const _handle = 1;",
  "const handles = [];",
  "const handleable = true;",
  "const handle = 1;",
  "function handle_click() {}",
  "const editor = { handlePaste: () => {} };",
  "const editor = { handlePaste() {} };",
  "class Editor { handlePaste() {} handleKey = 1; }",
  "editor.handlePaste();",
  "const { handleClick: onClick } = props;",
  "const element = <Field handleRef={ref} />;",
  "function Row({ handleClick }) {}",
  "const run = (handleClick) => handleClick();",
  "try {} catch (handleError) {}",
  'import { handleClick } from "x";',
  "const read = function handleRead() {};",
  "const Store = class handleStore {};",
  "class handleStore {}",
])("does not report a non-declaration name: %s", (source) => {
  expect(_getReports(source)).toEqual([]);
});

it("suppresses a handler under a reasoned disable", () => {
  const source = [
    "// eslint-disable-next-line avandar/handler-names -- Library callback name",
    "const handleClick = () => {};",
  ].join("\n");
  expect(_getReports(source)).toEqual([]);
});
