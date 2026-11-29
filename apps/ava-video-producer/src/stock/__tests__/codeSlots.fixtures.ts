import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { match } from "ts-pattern";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { VideoThemeProvider } from "../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { VideoThemeSnapshots } from "../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { parseStockInput } from "../contracts/parseStockInput/parseStockInput";
import { getTextFitReportFromContent } from "../contracts/stockTextLayout/getTextFitReportFromContent";
import { stockContracts } from "../registry/stockContracts";
import { StockGraphic } from "../StockGraphic/StockGraphic";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

/** Complete code-family inventories, tested against every shipped fixture. */
export const CODE_PRESETS = [
  "code-focus",
  "terminal-type",
  "scan-lines",
] as const;
/** Curated fixtures declare the admitted line height for every actual role. */
export function getCodeSource(
  font = "figtreeStudio",
  lineHeight = 1.5,
): VideoThemeSource {
  return VideoThemeSnapshots.toSource({
    snapshot: {
      themeId: "code-test",
      patches: [],
      documents: [
        {
          schemaVersion: 1,
          id: "code-test",
          label: "Code test",
          extends: "classic",
          other: {
            video: {
              atomic: { fontFamily: { selected: font } },
              semantic: {
                text: {
                  graphic: Object.fromEntries(
                    [
                      "eyebrow",
                      "pill",
                      "footnote",
                      "lineNumber",
                      "code",
                      "field",
                      "meta",
                    ].map((role) => {
                      return [
                        role,
                        { family: "$atomic.fontFamily.selected", lineHeight },
                      ];
                    }),
                  ),
                },
              },
            },
          },
        },
      ],
    },
    overrideIds: [],
  });
}
/** Pure report over the checked registered producer. */
export function getCodeReport(
  preset: (typeof CODE_PRESETS)[number],
  input: unknown,
  source = getCodeSource(),
): TextFitReport {
  const capability = stockContracts[preset].textLayout;
  assert.ok(capability, `${preset} declares its complete painted text`);
  return getTextFitReportFromContent({
    item: preset,
    revision: 0,
    slots: capability.getSlots({
      input,
      theme: makeResolvedVideoThemeFromSource(source),
      canvas: { width: 960, height: 600 },
    }),
  });
}
/** Full-reveal SVG for comparing preflight and drawing identities. */
export function renderCode(
  preset: (typeof CODE_PRESETS)[number],
  input: unknown,
  source = getCodeSource(),
  frame = 150,
): string {
  const theme = makeResolvedVideoThemeFromSource(source);
  const graphic =
    preset === "code-focus"
      ? createElement(StockGraphic, {
          preset,
          input: parseStockInput({ preset, rawInput: input, theme }),
          frame,
        })
      : preset === "terminal-type"
        ? createElement(StockGraphic, {
            preset,
            input: parseStockInput({ preset, rawInput: input, theme }),
            frame,
          })
        : createElement(StockGraphic, {
            preset,
            input: parseStockInput({ preset, rawInput: input, theme }),
            frame,
          });
  return renderToStaticMarkup(
    createElement(VideoThemeProvider, {
      source,
      element: "none",
      children: graphic,
    }),
  );
}

function _getCodeFocusExpectedIds(rawInput: unknown): readonly string[] {
  const input = parseStockInput({ preset: "code-focus", rawInput });
  return [
    "displayCopy.codeFocus",
    "displayCopy.exampleCode",
    "title",
    ...input.lines.flatMap((_, index) => {
      return [`lines.${index}.gutter`, `lines.${index}`];
    }),
    "footer",
  ];
}

function _getTerminalTypeExpectedIds(rawInput: unknown): readonly string[] {
  const input = parseStockInput({ preset: "terminal-type", rawInput });
  return [
    "displayCopy.terminalType",
    "title",
    "prompt.symbol",
    "command",
    ...input.steps.flatMap((_, index) => {
      return [`steps.${index}.text`, `steps.${index}.detail`];
    }),
    "response",
  ];
}

function _getScanLinesExpectedIds(rawInput: unknown): readonly string[] {
  const input = parseStockInput({ preset: "scan-lines", rawInput });
  return [
    "displayCopy.scanningPass",
    "displayCopy.sampleRecords",
    ...input.fields.map((_, index) => {
      return `fields.${index}`;
    }),
    "displayCopy.inspect",
    "displayCopy.verify",
  ];
}

/** Expected identities expose jointly omitted preflight/SVG copy. */
export function getCodeExpectedIds(
  preset: (typeof CODE_PRESETS)[number],
  rawInput: unknown,
): readonly string[] {
  return match(preset)
    .with("code-focus", () => {
      return _getCodeFocusExpectedIds(rawInput);
    })
    .with("terminal-type", () => {
      return _getTerminalTypeExpectedIds(rawInput);
    })
    .with("scan-lines", () => {
      return _getScanLinesExpectedIds(rawInput);
    })
    .exhaustive();
}
