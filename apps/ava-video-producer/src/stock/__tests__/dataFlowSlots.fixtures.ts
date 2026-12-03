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
import type {
  ResolvedVideoTheme,
  VideoThemeSource,
} from "../../videoTheme/videoTheme.types";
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
function _createSourceMergeGraphic(
  rawInput: unknown,
  theme: ResolvedVideoTheme,
  frame: number,
) {
  return createElement(StockGraphic, {
    preset: "source-merge",
    input: parseStockInput({ preset: "source-merge", rawInput, theme }),
    frame,
  });
}

function _createDataPipelineGraphic(
  rawInput: unknown,
  theme: ResolvedVideoTheme,
  frame: number,
) {
  return createElement(StockGraphic, {
    preset: "data-pipeline",
    input: parseStockInput({ preset: "data-pipeline", rawInput, theme }),
    frame,
  });
}

function _createSchemaMappingGraphic(
  rawInput: unknown,
  theme: ResolvedVideoTheme,
  frame: number,
) {
  return createElement(StockGraphic, {
    preset: "schema-mapping",
    input: parseStockInput({ preset: "schema-mapping", rawInput, theme }),
    frame,
  });
}

function _createPacketStreamGraphic(
  rawInput: unknown,
  theme: ResolvedVideoTheme,
  frame: number,
) {
  return createElement(StockGraphic, {
    preset: "packet-stream",
    input: parseStockInput({ preset: "packet-stream", rawInput, theme }),
    frame,
  });
}

function _createEventBusGraphic(
  rawInput: unknown,
  theme: ResolvedVideoTheme,
  frame: number,
) {
  return createElement(StockGraphic, {
    preset: "event-bus",
    input: parseStockInput({ preset: "event-bus", rawInput, theme }),
    frame,
  });
}

function _getGraphic(
  preset: (typeof PRESETS)[number],
  input: unknown,
  source: VideoThemeSource,
  frame: number,
) {
  const theme = makeResolvedVideoThemeFromSource(source);
  return match(preset)
    .with("source-merge", () => {
      return _createSourceMergeGraphic(input, theme, frame);
    })
    .with("data-pipeline", () => {
      return _createDataPipelineGraphic(input, theme, frame);
    })
    .with("schema-mapping", () => {
      return _createSchemaMappingGraphic(input, theme, frame);
    })
    .with("packet-stream", () => {
      return _createPacketStreamGraphic(input, theme, frame);
    })
    .with("event-bus", () => {
      return _createEventBusGraphic(input, theme, frame);
    })
    .exhaustive();
}

function _replaceFirst<T>(items: readonly T[], update: (item: T) => T): T[] {
  return items.map((item, index) => {
    return index === 0 ? update(item) : item;
  });
}

function _getSourceMergeBoundary(text: string) {
  const input = stockContracts["source-merge"].defaultInput;
  return {
    ...input,
    sources: _replaceFirst(input.sources, (source) => {
      return { ...source, name: text };
    }),
  };
}

function _getDataPipelineBoundary(text: string) {
  const input = stockContracts["data-pipeline"].defaultInput;
  return {
    ...input,
    stages: _replaceFirst(input.stages, (stage) => {
      return { ...stage, label: text };
    }),
  };
}

function _getPacketStreamBoundary(text: string) {
  const input = stockContracts["packet-stream"].defaultInput;
  return {
    ...input,
    lanes: _replaceFirst(input.lanes, (lane) => {
      return { ...lane, label: text };
    }),
  };
}

/** Replaces one constrained field for boundary tests. */
export function getDataFlowBoundaryInput(
  preset: (typeof PRESETS)[number],
  text: string,
): StockInputByPreset[(typeof PRESETS)[number]] {
  return match<
    (typeof PRESETS)[number],
    StockInputByPreset[(typeof PRESETS)[number]]
  >(preset)
    .with("source-merge", () => {
      return _getSourceMergeBoundary(text);
    })
    .with("data-pipeline", () => {
      return _getDataPipelineBoundary(text);
    })
    .with("schema-mapping", () => {
      return {
        ...stockContracts["schema-mapping"].defaultInput,
        sourceLabel: text,
      };
    })
    .with("packet-stream", () => {
      return _getPacketStreamBoundary(text);
    })
    .with("event-bus", () => {
      const input = stockContracts["event-bus"].defaultInput;
      return {
        ...input,
        producers: _replaceFirst(input.producers, () => {
          return text;
        }),
      };
    })
    .exhaustive();
}

function _getSourceMergeExpectedIds(rawInput: unknown): string[] {
  const input = parseStockInput({ preset: "source-merge", rawInput });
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

function _getDataPipelineExpectedIds(rawInput: unknown): string[] {
  const input = parseStockInput({ preset: "data-pipeline", rawInput });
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

function _getSchemaMappingExpectedIds(rawInput: unknown): string[] {
  const input = parseStockInput({ preset: "schema-mapping", rawInput });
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

function _getPacketStreamExpectedIds(rawInput: unknown): string[] {
  const input = parseStockInput({ preset: "packet-stream", rawInput });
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

function _getEventBusExpectedIds(rawInput: unknown): string[] {
  const input = parseStockInput({ preset: "event-bus", rawInput });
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

/** Independent expected inventory makes omitted renderer text visible. */
export function getDataFlowExpectedIds(
  preset: (typeof PRESETS)[number],
  rawInput: unknown,
): string[] {
  return match(preset)
    .with("source-merge", () => {
      return _getSourceMergeExpectedIds(rawInput);
    })
    .with("data-pipeline", () => {
      return _getDataPipelineExpectedIds(rawInput);
    })
    .with("schema-mapping", () => {
      return _getSchemaMappingExpectedIds(rawInput);
    })
    .with("packet-stream", () => {
      return _getPacketStreamExpectedIds(rawInput);
    })
    .with("event-bus", () => {
      return _getEventBusExpectedIds(rawInput);
    })
    .exhaustive();
}
