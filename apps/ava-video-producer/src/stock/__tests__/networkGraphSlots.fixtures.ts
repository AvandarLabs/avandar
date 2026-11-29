import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { VideoThemeProvider } from "../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { getScopedVideoThemeSource } from "../../videoTheme/VideoThemeScope/getScopedVideoThemeSource/getScopedVideoThemeSource";
import { VideoThemeSnapshots } from "../../videoTheme/VideoThemeSnapshots/VideoThemeSnapshots";
import { getTextFitReportFromContent } from "../contracts/stockTextLayout/getTextFitReportFromContent";
import { stockContracts } from "../registry/stockContracts";
import { StockGraphic } from "../StockGraphic/StockGraphic";
import type { VideoThemeSource } from "../../videoTheme/videoTheme.types";
import type { NetworkGraphInput } from "../presets/NetworkGraph/NetworkGraph.schema";

/** Standard canvas dimensions for NetworkGraph integration tests. */
export const NETWORK_GRAPH_CANVAS = { width: 960, height: 600 };

/** Default fixture input used across NetworkGraph slot integration tests. */
export const NETWORK_GRAPH_INPUT: NetworkGraphInput = {
  nodes: [
    { x: 200, y: 200, label: "WWWWWWWWW", detail: "e\u0301ß→✓" },
    { x: 600, y: 300, label: "East" },
  ],
  edges: [[0, 1]],
  showPackets: false,
};

function _createNetworkGraphGraphicText() {
  return {
    label: {
      family: "$atomic.fontFamily.primary",
      size: "$fontSizes.nodeLabel",
      lineHeight: 1.5,
      weight: "$atomic.fontWeight.custom",
      letterSpacing: "$atomic.letterSpacing.custom",
    },
    detail: {
      family: "$atomic.fontFamily.primary",
      transform: "uppercase" as const,
      lineHeight: 1.5,
      weight: "$atomic.fontWeight.custom",
      letterSpacing: "$atomic.letterSpacing.custom",
    },
  };
}

function _createNetworkGraphOverrides() {
  return {
    wide: { fontSizes: { nodeLabel: "2.0625rem" } },
    positioned: {
      components: {
        Node: {
          defaultProps: {
            radiusXl: 42,
            radiusSm: 31,
            labelOffset: 35,
            detailOffset: 58,
          },
        },
      },
    },
  };
}

/** Builds a JetBrains Mono NetworkGraph theme source with overrides. */
export function createNetworkGraphSource(
  overrideIds: string[] = [],
): VideoThemeSource {
  return VideoThemeSnapshots.toSource({
    overrideIds,
    snapshot: {
      themeId: "network-slot-test",
      patches: [],
      documents: [
        {
          schemaVersion: 1,
          id: "network-slot-test",
          label: "Network slot test",
          extends: "classic",
          fontSizes: { nodeLabel: "1.125rem" },
          other: {
            video: {
              atomic: {
                fontFamily: { primary: "jetbrainsMono" },
                fontWeight: { custom: 700 },
                letterSpacing: { custom: 0.02 },
              },
              semantic: {
                text: { graphic: _createNetworkGraphGraphicText() },
              },
            },
          },
          overrides: _createNetworkGraphOverrides(),
        },
      ],
    },
  });
}

/** Scopes curated eyebrow and pill roles onto the NetworkGraph test source. */
export function createNetworkGraphHeaderSource(): VideoThemeSource {
  return getScopedVideoThemeSource({
    outer: createNetworkGraphSource(),
    inner: {
      patches: [
        {
          other: {
            video: {
              semantic: {
                text: {
                  graphic: {
                    eyebrow: {
                      family: "$atomic.fontFamily.primary",
                      lineHeight: 1.5,
                    },
                    pill: {
                      family: "$atomic.fontFamily.primary",
                      lineHeight: 1.5,
                      numeric: "tabular-nums",
                    },
                  },
                },
              },
            },
          },
        },
      ],
    },
  });
}

/** Applies a rough box sketch profile over a NetworkGraph theme source. */
export function createNetworkGraphRoughHeaderSource(
  source = createNetworkGraphHeaderSource(),
): VideoThemeSource {
  return getScopedVideoThemeSource({
    outer: source,
    inner: {
      patches: [
        {
          other: {
            video: {
              atomic: {
                roughness: { rough: 2 },
                randomness: { md: 2 },
                bowing: { md: 1 },
                seed: { md: 1 },
              },
              semantic: { sketch: { box: "$sketch.profile.rough" } },
            },
          },
        },
      ],
    },
  });
}

/** Runs structural parsing and text-fit preflight for NetworkGraph. */
export function getNetworkGraphReport(
  input = NETWORK_GRAPH_INPUT,
  source = createNetworkGraphSource(),
): ReturnType<typeof getTextFitReportFromContent> {
  const capability = stockContracts["network-graph"].textLayout;
  assert.ok(
    capability,
    "NetworkGraph declares paired structural schema and slots",
  );
  const parsed = capability.structuralSchema.parse(input);
  return getTextFitReportFromContent({
    item: "network-graph",
    revision: "edit-9",
    slots: capability.getSlots({
      input: parsed,
      theme: makeResolvedVideoThemeFromSource(source),
      canvas: NETWORK_GRAPH_CANVAS,
    }),
  });
}

/** Renders NetworkGraph to static SVG markup at frame 120. */
export function renderNetworkGraph(
  input = NETWORK_GRAPH_INPUT,
  source = createNetworkGraphSource(),
): string {
  return renderToStaticMarkup(
    createElement(VideoThemeProvider, {
      source,
      element: "none",
      children: createElement(StockGraphic, {
        preset: "network-graph",
        frame: 120,
        input,
      }),
    }),
  );
}
