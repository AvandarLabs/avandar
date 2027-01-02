const RENDER = "avandar(no-jsx-render-helper)";
const EFFECT = "avandar(named-effect-callback)";
const TAUTOLOGY = "avandar(no-tautological-test)";
const COPY = "avandar(translated-display-copy)";
const ESCAPE = "avandar(no-translation-function-escape)";
const MODULE = "avandar(no-stateless-create-module)";
const STYLE = "avandar(static-ui-styles)";
/** Expected root diagnostic code for JSX in a plain source file. */
export const JSX_EXTENSION = "react(jsx-filename-extension)";

const ROW_TS = [
  "function _renderCell(): React.JSX.Element {",
  "  return <span />;",
  "}",
  "",
  "/** Displays a row. */",
  "export function Row(): React.JSX.Element {",
  "  return <div>{_renderCell()}</div>;",
  "}",
  "",
].join("\n");

const STYLED_ROW_JS = ROW_TS.replaceAll(": React.JSX.Element", "").replace(
  "<span />",
  '<span style={{ padding: 2 }} className="w-full" />',
);

const EFFECT_TS = [
  'import { useEffect as onEffect } from "react";',
  "",
  "/** Logs when mounted. */",
  "export function useRefresh(): void {",
  "  onEffect(() => {",
  '    console.log("mounted");',
  "  }, []);",
  "}",
  "",
].join("\n");

const CLOSED_TEST = [
  'import { it as run, expect as expectValue } from "vitest";',
  "",
  'run("flag", () => {',
  "  expectValue(true).toBe(true);",
  "});",
  "",
].join("\n");

const KNOWN_COPY = [
  'import { notifySuccess as ok } from "@/utils/notifications/notify";',
  "",
  'ok("Saved");',
  "",
].join("\n");

const ESCAPING_TRANSLATOR = [
  'import { t as translate } from "@lingui/core/macro";',
  "",
  "console.log(translate);",
  "",
].join("\n");

const PRODUCT_UI = [
  'const view = <div title="Help" className="w-full">Saved</div>;',
  "",
].join("\n");

const PRODUCT_EXCLUSIONS = [
  "src/__tests__/Copy.tsx",
  "src/nested/__fixtures__/Copy.tsx",
  "src/nested/__mocks__/Copy.tsx",
  "src/tests/Copy.tsx",
  "src/fixtures/Copy.tsx",
  "src/test-utils/Copy.tsx",
  "src/test-support/Copy.tsx",
  "src/Copy.test.tsx",
  "src/nested/Copy.spec.jsx",
  "src/Copy.fixture.tsx",
  "src/Copy.fixtures.tsx",
  "src/Copy.stories.tsx",
  "src/nested/CopyFixtures.tsx",
  "packages/web/ui/src/__tests__/Copy.tsx",
  "packages/web/ui/src/CopyFixtures.jsx",
  "shared/emails/Copy.tsx",
  "shared/EmailClient/nested/Copy.tsx",
  "shared/test-utils/Copy.tsx",
  "apps/ava-video-producer/src/Copy.tsx",
  "plugins/example/src/Copy.tsx",
  "Copy.tsx",
];

/** Files and expected diagnostic codes for root UI rule coverage. */
export const FIXTURES: ReadonlyArray<
  Readonly<{
    path: string;
    source: string;
    codes: readonly string[];
    ignored?: boolean;
  }>
> = [
  { path: "src/Row.tsx", source: ROW_TS, codes: [RENDER] },
  {
    path: "src/StyledRow.jsx",
    source: STYLED_ROW_JS,
    codes: [RENDER, STYLE, STYLE],
  },
  { path: "src/StyledRow.js", source: STYLED_ROW_JS, codes: [JSX_EXTENSION] },
  {
    path: "Row.jsx",
    source: ROW_TS.replaceAll(": React.JSX.Element", ""),
    codes: [RENDER],
  },
  {
    path: "src/OneComponent.tsx",
    source:
      "/** Renders a row. */\nexport function Row(): React.JSX.Element {\n  return <div />;\n}\n",
    codes: [],
  },
  {
    path: "src/TwoComponents.tsx",
    source:
      "/** Displays a row. */\nexport function Row(): React.JSX.Element {\n  return <div />;\n}\n\n/** Displays another row. */\nexport function Other(): React.JSX.Element {\n  return <Row />;\n}\n",
    codes: ["react(no-multi-comp)"],
  },
  { path: "src/hooks/useRefresh.ts", source: EFFECT_TS, codes: [EFFECT] },
  {
    path: "src/hooks/useRefresh.mjs",
    source: EFFECT_TS.replace(": void", ""),
    codes: [],
  },
  { path: "src/hooks/useRefresh.mts", source: EFFECT_TS, codes: [] },
  {
    path: "packages/web/ui/src/hooks/useRefresh.jsx",
    source: EFFECT_TS.replace(": void", ""),
    codes: [EFFECT],
  },
  {
    path: "useRefresh.js",
    source: EFFECT_TS.replace(": void", ""),
    codes: [EFFECT],
  },
  {
    path: "src/Refresh.tsx",
    source: EFFECT_TS,
    codes: [EFFECT],
  },
  {
    path: "src/hooks/useNamed.ts",
    source: EFFECT_TS.replace("onEffect(() => {", "onEffect(function log() {"),
    codes: [],
  },
  {
    path: "src/noAssertion.test.ts",
    source:
      'import { it } from "vitest";\n\nit("runs", () => {\n  console.log("ran");\n});\n',
    codes: ["vitest(expect-expect)"],
  },
  { path: "src/closed.test.ts", source: CLOSED_TEST, codes: [TAUTOLOGY] },
  { path: "closed.spec.js", source: CLOSED_TEST, codes: [TAUTOLOGY] },
  { path: "tests/closed.test.mjs", source: CLOSED_TEST, codes: [TAUTOLOGY] },
  { path: "src/closed.test.jsx", source: CLOSED_TEST, codes: [TAUTOLOGY] },
  { path: "src/closed.spec.tsx", source: CLOSED_TEST, codes: [TAUTOLOGY] },
  {
    path: "src/meaningful.test.ts",
    source: CLOSED_TEST.replace(
      "expectValue(true)",
      "expectValue(1 + 1)",
    ).replace("toBe(true)", "toBe(2)"),
    codes: [],
  },
  {
    path: "src/checkAlias.test.ts",
    source: CLOSED_TEST.replaceAll("expectValue", "check"),
    codes: ["vitest(expect-expect)"],
  },
  { path: "src/closed.ts", source: CLOSED_TEST, codes: [] },
  { path: "tests/e2e/closed.spec.ts", source: CLOSED_TEST, codes: [] },
  {
    path: "tests/e2e/playwright.spec.ts",
    source: CLOSED_TEST.replace('"vitest"', '"@playwright/test"').replace(
      "it as run",
      "test as run",
    ),
    codes: [],
  },
  { path: "src/known.ts", source: KNOWN_COPY, codes: [COPY] },
  { path: "src/nested/known.js", source: KNOWN_COPY, codes: [COPY] },
  {
    path: "src/JsxInPlainFile.js",
    source: [
      'import { notifySuccess as ok } from "@/utils/notifications/notify";',
      'import { t as translate } from "@lingui/core/macro";',
      "",
      'ok("Saved");',
      "console.log(translate);",
      'const view = <div title="Help" renderText={translate}>Visible {"Copy"}{translate}</div>;',
      "",
    ].join("\n"),
    codes: [COPY, ESCAPE, JSX_EXTENSION],
  },
  { path: "src/known.test.ts", source: KNOWN_COPY, codes: [] },
  {
    path: "shared/known.ts",
    source:
      'import { notifications as toast } from "@mantine/notifications";\n\ntoast.show({ message: "Saved" });\n',
    codes: [COPY],
  },
  { path: "src/translator.js", source: ESCAPING_TRANSLATOR, codes: [ESCAPE] },
  {
    path: "shared/nested/translator.ts",
    source: ESCAPING_TRANSLATOR,
    codes: [ESCAPE],
  },
  {
    path: "packages/web/ui/src/translator.ts",
    source: ESCAPING_TRANSLATOR,
    codes: [ESCAPE],
  },
  { path: "src/translator.test.ts", source: ESCAPING_TRANSLATOR, codes: [] },
  {
    path: "shared/EmailClient/translator.ts",
    source: ESCAPING_TRANSLATOR,
    codes: [],
  },
  {
    path: "src/translated.tsx",
    source:
      'import { Trans as Tr } from "@lingui/react/macro";\n\nconst view = <Tr>Saved</Tr>;\n',
    codes: [],
  },
  {
    path: "src/Ui.tsx",
    source: PRODUCT_UI,
    codes: [COPY, COPY, STYLE],
  },
  {
    path: "packages/web/ui/src/nested/Ui.jsx",
    source: PRODUCT_UI,
    codes: [COPY, COPY, STYLE],
  },
  { path: "shared/nested/Ui.tsx", source: PRODUCT_UI, codes: [COPY, COPY] },
  {
    path: "src/StaticStyle.tsx",
    source: "const view = <div style={{ padding: 2 }} />;\n",
    codes: [STYLE],
  },
  {
    path: "src/DynamicStyle.jsx",
    source:
      "const view = <div style={{ padding: value }} className={classes.row} />;\n",
    codes: [],
  },
  {
    path: "src/MathOps.ts",
    source:
      'import { createModule as make } from "@avandar/modules";\n\nconst MathOps = make("MathOps", {\n  builder: () => {\n    return { version: 1 };\n  },\n});\n',
    codes: [MODULE],
  },
  {
    path: "src/MathOps.tsx",
    source:
      'import { createModule } from "@avandar/modules";\n\nconst MathOps = createModule("MathOps", {\n  builder: () => {\n    return { version: 1 };\n  },\n});\n',
    codes: [MODULE],
  },
  {
    path: "MathOps.js",
    source:
      'import { createModule } from "@avandar/modules";\n\nconst MathOps = createModule("MathOps", {\n  builder: () => {\n    return { version: 1 };\n  },\n});\n',
    codes: [],
  },
  {
    path: "src/MathOps.d.ts",
    source: "declare const version: number;\n",
    codes: [],
  },
  {
    path: "src/missingReason.ts",
    source: KNOWN_COPY.replace(
      'ok("Saved");',
      '// oxlint-disable-next-line avandar/translated-display-copy\nok("Saved");',
    ),
    codes: ["avandar(require-disable-reason)"],
  },
  {
    path: "src/acceptedReason.ts",
    source: KNOWN_COPY.replace(
      'ok("Saved");',
      '// oxlint-disable-next-line avandar/translated-display-copy -- Vendor copy\nok("Saved");',
    ),
    codes: [],
  },
  ...PRODUCT_EXCLUSIONS.flatMap((path) => {
    return [
      { path, source: PRODUCT_UI, codes: [] },
      {
        path: path.replace("Copy", "Translator"),
        source: ESCAPING_TRANSLATOR,
        codes: [],
      },
    ];
  }),
  { path: "src/Ui.gen.tsx", source: PRODUCT_UI, codes: [], ignored: true },
  { path: "src/dist/Ui.tsx", source: PRODUCT_UI, codes: [], ignored: true },
  { path: "src/.temp/Ui.tsx", source: PRODUCT_UI, codes: [], ignored: true },
  {
    path: "src/locales/en/messages.ts",
    source: KNOWN_COPY,
    codes: [],
    ignored: true,
  },
];

/** Expected exclusions for root product and test path overrides. */
export const TEST_PATH_EXCLUDES = [
  "**/{__tests__,__fixtures__,__mocks__,tests,fixtures,test-utils,test-support}/**",
  "**/*.{test,spec,fixture,fixtures,stories}.*",
  "**/*Fixtures.*",
  "**/*.d.ts",
];

/** Expected root override paths for product copy rules. */
export const PRODUCT_COPY_FILES = [
  "src/**/*.{js,jsx,ts,tsx}",
  "packages/web/*/src/**/*.{js,jsx,ts,tsx}",
  "shared/**/*.{js,jsx,ts,tsx}",
];
/** Expected exclusions for root product copy rules. */
export const PRODUCT_COPY_EXCLUDES = [
  "shared/emails/**",
  "shared/EmailClient/**",
  ...TEST_PATH_EXCLUDES,
];
