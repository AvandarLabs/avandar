import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { match } from "ts-pattern";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { VideoThemeProvider } from "../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { parseStockInput } from "../contracts/parseStockInput/parseStockInput";
import { getTextFitReportFromContent } from "../contracts/stockTextLayout/getTextFitReportFromContent";
import { stockContracts } from "../registry/stockContracts";
import { StockGraphic } from "../StockGraphic/StockGraphic";
import { getChartSource } from "./chartSlots.fixtures";
import type {
  ResolvedVideoTheme,
  VideoThemeSource,
} from "../../videoTheme/videoTheme.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

/** Original interface presets with complete declared inventories. */
export const INTERFACE_PRESETS = [
  "dot-matrix",
  "stagger-cards",
  "word-reveal",
  "status-cycle",
] as const;

/** Every painted interface role explicitly uses the selected curated style. */
export function getInterfaceSource(
  font = "figtreeStudio",
  lineHeight = 1.5,
): VideoThemeSource {
  return getScopedVideoThemeSource({
    outer: getChartSource(font, lineHeight),
    inner: {
      patches: [
        {
          other: {
            video: {
              semantic: {
                text: {
                  graphic: Object.fromEntries(
                    ["label", "caption", "question"].map((role) => {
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
  });
}

/** Measures the checked producer without mounting a renderer. */
export function getInterfaceReport(
  preset: (typeof INTERFACE_PRESETS)[number],
  input: unknown,
  source = getInterfaceSource(),
): TextFitReport {
  const capability = stockContracts[preset].textLayout;
  assert.ok(capability);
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

function _createDotMatrixGraphic(
  rawInput: unknown,
  theme: ResolvedVideoTheme,
  frame: number,
) {
  return createElement(StockGraphic, {
    preset: "dot-matrix",
    input: parseStockInput({ preset: "dot-matrix", rawInput, theme }),
    frame,
  });
}

function _createStaggerCardsGraphic(
  rawInput: unknown,
  theme: ResolvedVideoTheme,
  frame: number,
) {
  return createElement(StockGraphic, {
    preset: "stagger-cards",
    input: parseStockInput({ preset: "stagger-cards", rawInput, theme }),
    frame,
  });
}

function _createWordRevealGraphic(
  rawInput: unknown,
  theme: ResolvedVideoTheme,
  frame: number,
) {
  return createElement(StockGraphic, {
    preset: "word-reveal",
    input: parseStockInput({ preset: "word-reveal", rawInput, theme }),
    frame,
  });
}

function _createStatusCycleGraphic(
  rawInput: unknown,
  theme: ResolvedVideoTheme,
  frame: number,
) {
  return createElement(StockGraphic, {
    preset: "status-cycle",
    input: parseStockInput({ preset: "status-cycle", rawInput, theme }),
    frame,
  });
}

function _createInterfaceGraphic(
  preset: (typeof INTERFACE_PRESETS)[number],
  input: unknown,
  source: VideoThemeSource,
  frame: number,
) {
  const theme = makeResolvedVideoThemeFromSource(source);
  return match(preset)
    .with("dot-matrix", () => {
      return _createDotMatrixGraphic(input, theme, frame);
    })
    .with("stagger-cards", () => {
      return _createStaggerCardsGraphic(input, theme, frame);
    })
    .with("word-reveal", () => {
      return _createWordRevealGraphic(input, theme, frame);
    })
    .with("status-cycle", () => {
      return _createStatusCycleGraphic(input, theme, frame);
    })
    .exhaustive();
}

/** Complete bindings passed to themed parsing and frame-controlled SSR. */
export function renderInterface(
  preset: (typeof INTERFACE_PRESETS)[number],
  input: unknown,
  source = getInterfaceSource(),
  frame = 150,
): string {
  return renderToStaticMarkup(
    createElement(VideoThemeProvider, {
      source,
      element: "none",
      children: _createInterfaceGraphic(preset, input, source, frame),
    }),
  );
}

function _getDotMatrixExpectedIds(rawInput: unknown, font: string): string[] {
  const input = stockContracts["dot-matrix"].inputSchema.parse(rawInput);
  return [
    "displayCopy.cohortMatrix",
    "displayCopy.fictionalData",
    "heading",
    "selectedCount",
    "displayCopy.cohortTotal",
    "cohortLabel",
    ...input.groups.flatMap((_, index) => {
      return input.showLegend
        ? [`groups.${index}.legend`]
        : font === "arial"
          ? [`groups.${index}.label`]
          : [];
    }),
    "displayCopy.illustrativeCohort",
  ];
}

function _getStaggerCardsExpectedIds(rawInput: unknown): string[] {
  const input = stockContracts["stagger-cards"].inputSchema.parse(rawInput);
  return [
    "displayCopy.staggeredAssembly",
    "heading",
    ...input.cards.flatMap((_, index) => {
      return [
        `cards.${index}.number`,
        `cards.${index}.label`,
        `cards.${index}.detail`,
      ];
    }),
    "displayCopy.conceptualCards",
    "displayCopy.siblingsArriveInSequence",
  ];
}

function _getWordRevealExpectedIds(rawInput: unknown): string[] {
  const input = stockContracts["word-reveal"].inputSchema.parse(rawInput);
  return [
    "displayCopy.maskedWordReveal",
    ...input.words.map((_, index) => {
      return `words.${index}.word`;
    }),
    "displayCopy.kineticTypographyOneWordAtATime",
    "displayCopy.translationMaskFixedTypeSize",
  ];
}

function _getStatusCycleExpectedIds(rawInput: unknown): string[] {
  const input = stockContracts["status-cycle"].inputSchema.parse(rawInput);
  return [
    "displayCopy.statusCycle",
    "displayCopy.exampleState",
    ...input.states.flatMap((_, index) => {
      return [
        `states.${index}.label`,
        `states.${index}.detail`,
        `states.${index}.timeline`,
      ];
    }),
    "displayCopy.runStatus",
    "displayCopy.sampleTask",
    "progress",
  ];
}

/** Literal independent inventory of every input and fixed-copy slot. */
export function getInterfaceExpectedIds(
  preset: (typeof INTERFACE_PRESETS)[number],
  rawInput: unknown,
  font = "figtreeStudio",
): string[] {
  return match(preset)
    .with("dot-matrix", () => {
      return _getDotMatrixExpectedIds(rawInput, font);
    })
    .with("stagger-cards", () => {
      return _getStaggerCardsExpectedIds(rawInput);
    })
    .with("word-reveal", () => {
      return _getWordRevealExpectedIds(rawInput);
    })
    .with("status-cycle", () => {
      return _getStatusCycleExpectedIds(rawInput);
    })
    .exhaustive();
}
