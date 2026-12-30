import { isDefined } from "@avandar/utils";
import { VIDEO_FONT_REGISTRY } from "../../../videoTheme/videoFontRegistry/VideoFonts";
import { getTextFitInsideOwnBounds } from "../../textFit/getTextFitInsideOwnBounds";
import { getSingleLineSlotFromHint } from "../../textFit/textFitSlotHelpers";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { DETAIL_WIDTH } from "./NodeTraversal.constants";
import type { NodeTraversalInput } from "../../presets/NodeTraversal/NodeTraversal.schema";

/** A size at which any detail can be measured, however wide its letters. */
const PROBE_SIZE = 10;
/** Air left in a filled slot, so rounding never makes a detail too wide. */
const SLOT_AIR = 0.5;

/**
 * The size every node's detail is set in: the theme's own, unless that makes
 * one of them wider than its slot. Then all of them are set smaller, so that
 * the widest just fits and the graph keeps one size of detail. For example, a
 * long field name stays whole when a theme raises its small type.
 *
 * Only fonts with measured letters are fitted. Classic admits a detail by its
 * letters and never by the theme's size, so it keeps that size.
 */
export function useDetailSize(nodes: NodeTraversalInput["nodes"]): number {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.detail;
  if (VIDEO_FONT_REGISTRY[role.fontId].source !== "curated") {
    return role.fontSize;
  }
  const widths = nodes
    .map(({ detail }) => {
      return detail;
    })
    .filter(isDefined)
    .map((text) => {
      const measured = getTextFitInsideOwnBounds(
        getSingleLineSlotFromHint({
          item: "node-traversal",
          role,
          tokenPath: "text.graphic.detail",
          text,
          fontSize: PROBE_SIZE,
          x: 0,
          y: PROBE_SIZE,
        }),
      );
      // A detail the font cannot draw reports why itself, at any size.
      return measured.ok ? measured.value.width / PROBE_SIZE : 0;
    });
  const widest = Math.max(0, ...widths);
  return widest * role.fontSize > DETAIL_WIDTH
    ? (DETAIL_WIDTH - SLOT_AIR) / widest
    : role.fontSize;
}
