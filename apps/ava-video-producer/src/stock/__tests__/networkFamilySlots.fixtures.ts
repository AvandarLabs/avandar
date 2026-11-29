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
import type { TextFitReport } from "../contracts/stockTextLayout/stockTextLayout.types";

/** Presets whose checked contracts and renderers share these fixtures. */
export const PRESETS = [
  "node-traversal",
  "radial-network",
  "plexus-field",
  "orbital-system",
] as const;
const ROLES = [
  "eyebrow",
  "caption",
  "label",
  "detail",
  "title",
  "heading",
  "footnote",
  "data",
  "pill",
  "code",
] as const;
/** Authored network viewBox used by the integration fixtures. */
export const CANVAS = { width: 960, height: 600 };
/** Theme source for curated network integration checks. */
export function getNetworkFamilySource(
  font = "figtreeStudio",
): VideoThemeSource {
  return VideoThemeSnapshots.toSource({
    snapshot: {
      themeId: "network-family-test",
      patches: [],
      documents: [
        {
          schemaVersion: 1,
          id: "network-family-test",
          label: "Network family test",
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
                        {
                          family: "$atomic.fontFamily.selected",
                          lineHeight: 1.5,
                        },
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
/** Builds checked reports for the network integration fixtures. */
export function getNetworkFamilyReport(
  preset: (typeof PRESETS)[number],
  input: unknown,
  source = getNetworkFamilySource(),
): TextFitReport {
  const capability = stockContracts[preset].textLayout;
  assert.ok(capability, `${preset} declares checked slots`);
  return getTextFitReportFromContent({
    item: preset,
    revision: "fixture",
    slots: capability.getSlots({
      input,
      theme: makeResolvedVideoThemeFromSource(source),
      canvas: CANVAS,
    }),
  });
}
/** Renders a supplied network fixture with the same explicit theme. */
export function renderNetworkFamily(
  preset: (typeof PRESETS)[number],
  input: unknown,
  source = getNetworkFamilySource(),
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

function _createNodeTraversalGraphic(
  rawInput: unknown,
  theme: ResolvedVideoTheme,
  frame: number,
) {
  return createElement(StockGraphic, {
    preset: "node-traversal",
    input: parseStockInput({ preset: "node-traversal", rawInput, theme }),
    frame,
  });
}

function _createRadialNetworkGraphic(
  rawInput: unknown,
  theme: ResolvedVideoTheme,
  frame: number,
) {
  return createElement(StockGraphic, {
    preset: "radial-network",
    input: parseStockInput({ preset: "radial-network", rawInput, theme }),
    frame,
  });
}

function _createPlexusFieldGraphic(
  rawInput: unknown,
  theme: ResolvedVideoTheme,
  frame: number,
) {
  return createElement(StockGraphic, {
    preset: "plexus-field",
    input: parseStockInput({ preset: "plexus-field", rawInput, theme }),
    frame,
  });
}

function _createOrbitalSystemGraphic(
  rawInput: unknown,
  theme: ResolvedVideoTheme,
  frame: number,
) {
  return createElement(StockGraphic, {
    preset: "orbital-system",
    input: parseStockInput({ preset: "orbital-system", rawInput, theme }),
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
    .with("node-traversal", () => {
      return _createNodeTraversalGraphic(input, theme, frame);
    })
    .with("radial-network", () => {
      return _createRadialNetworkGraphic(input, theme, frame);
    })
    .with("plexus-field", () => {
      return _createPlexusFieldGraphic(input, theme, frame);
    })
    .with("orbital-system", () => {
      return _createOrbitalSystemGraphic(input, theme, frame);
    })
    .exhaustive();
}
