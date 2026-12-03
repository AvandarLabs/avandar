import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { makeResolvedVideoThemeFromSource } from "../../videoTheme/makeResolvedVideoThemeFromSource/makeResolvedVideoThemeFromSource";
import { VideoThemeProvider } from "../../videoTheme/VideoThemeProvider/VideoThemeProvider";
import { ActorAttributionSplit } from "../presets/ActorAttributionSplit/ActorAttributionSplit";
import { ArgumentBridge } from "../presets/ArgumentBridge/ArgumentBridge";
import { stockContracts } from "../registry/stockContracts";
import { getChartSource } from "./chartSlots.fixtures";
import type { TextSlot } from "../contracts/stockTextLayout/stockTextLayout.types";
/**
 * The two registered wrapped-label families covered by these integration
 * tests.
 */
export const GENERAL_WRAPPED_PRESETS = [
  "actor-attribution-split",
  "argument-bridge",
] as const;
/** Runs the actual checked registered producer with a scoped source. */
export function getGeneralSlots(
  preset: (typeof GENERAL_WRAPPED_PRESETS)[number],
  input: unknown,
  font = "figtreeStudio",
  source = getChartSource(font),
): readonly TextSlot[] {
  const contract = stockContracts[preset];
  assert.ok(contract.textLayout, `${preset} must declare all painted copy`);
  return contract.textLayout.getSlots({
    input,
    theme: makeResolvedVideoThemeFromSource(source),
    canvas: { width: 960, height: 600 },
  });
}
/** Draws actual preset children with the same effective theme as preflight. */
export function renderGeneral(
  preset: (typeof GENERAL_WRAPPED_PRESETS)[number],
  font = "figtreeStudio",
  frame = 150,
  input: unknown = stockContracts[preset].defaultInput,
  source = getChartSource(font),
): string {
  const graphic =
    preset === "actor-attribution-split"
      ? createElement(ActorAttributionSplit, {
          input: stockContracts[preset].inputSchema.parse(input),
          frame,
          accent: "#3caeff",
          id: preset,
        })
      : createElement(ArgumentBridge, {
          input: stockContracts[preset].inputSchema.parse(input),
          frame,
          accent: "#3caeff",
          id: preset,
        });
  return renderToStaticMarkup(
    createElement(VideoThemeProvider, {
      source,
      element: "none",
      children: graphic,
    }),
  );
}
