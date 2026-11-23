import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { VideoThemeProvider } from "../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { VideoThemeSnapshots } from "../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { parseStockInput } from "../contracts/parseStockInput/parseStockInput";
import { getTextFitReportFromContent } from "../contracts/stockTextLayout/getTextFitReportFromContent";
import { stockContracts } from "../registry/stockContracts";
import { StockGraphic } from "../StockGraphic/StockGraphic";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { StockInputByPreset } from "../contracts/StockContract.types";
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

/** Presets with a complete data flow text inventory. */
export const PRESETS = [
  "source-merge",
  "data-pipeline",
  "schema-mapping",
  "packet-stream",
  "event-bus",
] as const;
const ROLES = [
  "eyebrow",
  "pill",
  "title",
  "secondary",
  "itemLabel",
  "note",
  "display",
  "cardTitle",
  "meta",
  "detail",
  "code",
  "panelTitle",
  "field",
];
/** Curated fixtures explicitly declare the admitted 1.5 line height. */
export function getDataFlowSource(
  font = "figtreeStudio",
  lineHeight = 1.5,
): VideoThemeSource {
  return VideoThemeSnapshots.toSource({
    snapshot: {
      themeId: "data-flow-test",
      patches: [],
      documents: [
        {
          schemaVersion: 1,
          id: "data-flow-test",
          label: "Data flow test",
          extends: "classic",
          other: {
            video: {
              atomic: { fontFamily: { selected: font } },
              semantic: {
                text: {
                  graphic: Object.fromEntries(
                    ROLES.map((role) => {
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
/** Runs the structurally checked capability before rendering. */
export function getDataFlowReport(
  preset: (typeof PRESETS)[number],
  input: unknown,
  source = getDataFlowSource(),
): TextFitReport {
  const capability = stockContracts[preset].textLayout;
  assert.ok(capability, `${preset} declares its complete painted text`);
  return getTextFitReportFromContent({
    item: preset,
    revision: "fixture",
    slots: capability.getSlots({
      input,
      theme: makeResolvedVideoThemeFromSource(source),
      canvas: { width: 960, height: 600 },
    }),
  });
}
/** Renders through themed parsing with correlated preset types. */
export function renderDataFlow(
  preset: (typeof PRESETS)[number],
  input: unknown,
  source = getDataFlowSource(),
  frame = 120,
): string {
  return renderToStaticMarkup(
    createElement(VideoThemeProvider, {
      source,
      element: "none",
      children: _getGraphic(preset, input, source, frame),
    }),
  );
}
function _getGraphic(
  preset: (typeof PRESETS)[number],
  input: unknown,
  source: VideoThemeSource,
  frame: number,
) {
  const theme = makeResolvedVideoThemeFromSource(source);
  switch (preset) {
    case "source-merge":
      return createElement(StockGraphic, {
        preset,
        input: parseStockInput({ preset, rawInput: input, theme }),
        frame,
      });
    case "data-pipeline":
      return createElement(StockGraphic, {
        preset,
        input: parseStockInput({ preset, rawInput: input, theme }),
        frame,
      });
    case "schema-mapping":
      return createElement(StockGraphic, {
        preset,
        input: parseStockInput({ preset, rawInput: input, theme }),
        frame,
      });
    case "packet-stream":
      return createElement(StockGraphic, {
        preset,
        input: parseStockInput({ preset, rawInput: input, theme }),
        frame,
      });
    case "event-bus":
      return createElement(StockGraphic, {
        preset,
        input: parseStockInput({ preset, rawInput: input, theme }),
        frame,
      });
  }
}
/** Replaces one constrained field for boundary tests. */
export function getDataFlowBoundaryInput(
  preset: (typeof PRESETS)[number],
  text: string,
): StockInputByPreset[(typeof PRESETS)[number]] {
  switch (preset) {
    case "source-merge": {
      const input = stockContracts[preset].defaultInput;
      return {
        ...input,
        sources: input.sources.map((source, index) => {
          return index === 0 ? { ...source, name: text } : source;
        }),
      };
    }
    case "data-pipeline": {
      const input = stockContracts[preset].defaultInput;
      return {
        ...input,
        stages: input.stages.map((stage, index) => {
          return index === 0 ? { ...stage, label: text } : stage;
        }),
      };
    }
    case "schema-mapping":
      return { ...stockContracts[preset].defaultInput, sourceLabel: text };
    case "packet-stream": {
      const input = stockContracts[preset].defaultInput;
      return {
        ...input,
        lanes: input.lanes.map((lane, index) => {
          return index === 0 ? { ...lane, label: text } : lane;
        }),
      };
    }
    case "event-bus": {
      const input = stockContracts[preset].defaultInput;
      return {
        ...input,
        producers: input.producers.map((name, index) => {
          return index === 0 ? text : name;
        }),
      };
    }
  }
}
/** Independent expected inventory makes omitted renderer text visible. */
export function getDataFlowExpectedIds(
  preset: (typeof PRESETS)[number],
  rawInput: unknown,
): string[] {
  switch (preset) {
    case "source-merge": {
      const input = parseStockInput({ preset, rawInput });
      return [
        "header.unifyTheInputs",
        ...input.sources.flatMap((_, index) => {
          return [`sources.${index}.kind`, `sources.${index}.name`];
        }),
        "displayCopy.merge",
        "destination.label",
        "destination.detail",
        "displayCopy.conceptualDataFlow",
      ];
    }
    case "data-pipeline": {
      const input = parseStockInput({ preset, rawInput });
      return [
        "header.dataPipeline",
        "heading",
        ...input.stages.flatMap((_, index) => {
          return [
            `stages.${index}.ordinal`,
            `stages.${index}.label`,
            `stages.${index}.detail`,
          ];
        }),
        "footer.input",
        "footer.output",
      ];
    }
    case "schema-mapping": {
      const input = parseStockInput({ preset, rawInput });
      return [
        "header.schemaMapping",
        "sourceLabel",
        "targetLabel",
        ...input.mappings.flatMap((_, index) => {
          return [
            `mappings.${index}.source`,
            `mappings.${index}.target`,
            `mappings.${index}.type`,
          ];
        }),
        "caption.differentNamesExplicitConnections",
      ];
    }
    case "packet-stream": {
      const input = parseStockInput({ preset, rawInput });
      return [
        "header.packetStream",
        "heading",
        ...input.lanes.map((_, index) => {
          return `lanes.${index}.label`;
        }),
        "footer.produce",
        "footer.transport",
        "footer.receive",
      ];
    }
    case "event-bus": {
      const input = parseStockInput({ preset, rawInput });
      return [
        "heading",
        ...input.producers.flatMap((_, index) => {
          return [`producers.${index}`, `producers.${index}.ordinal`];
        }),
        ...input.subscribers.flatMap((_, index) => {
          return [`subscribers.${index}`, `subscribers.${index}.ordinal`];
        }),
      ];
    }
  }
}
