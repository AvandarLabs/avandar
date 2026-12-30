import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SHEET } from "./briefGeometryHelpers";
import { isClearOfFlaps, isOnTray } from "./envelopeGeometryHelpers";
import { getBriefLetters } from "./getBriefLetters";
import { useEnvelopeLineWidth } from "./useEnvelopeLineWidth";
import type { Input } from "./SealedHandoff.schema";
import type { HandoffPhases } from "./useHandoffPhases";

/** What the envelope has come to. Each one names a title of the input. */
export type HandoffTitle = "contents" | "covered" | "received" | "opened";

/** A brief without any ink has only its sheet to show. */
const BLANK_SHEET = {
  left: SHEET.x,
  top: SHEET.y,
  right: SHEET.x + SHEET.width,
  bottom: SHEET.y + SHEET.height,
};

/** How far a `SteadyShape` drawn by hand may leave its edge. */
const MAX_STRAY = 1.5;

/**
 * Names the furthest thing the envelope has come to on a frame. It is received
 * once its outline touches the tray's, and opened once no flap, outline
 * included, covers a letter of the brief, or the sheet of a blank one.
 */
export function useHandoffTitle({
  phases: { folds, isClosed, travel },
  input: { brief },
}: Readonly<{ phases: HandoffPhases; input: Input }>): HandoffTitle {
  const { text, sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useEnvelopeLineWidth();
  if (!isOnTray({ travel, strokeWidth })) {
    return isClosed ? "covered" : "contents";
  }
  const stray = sketch.shape.roughness > 0 ? MAX_STRAY : 0;
  const letters = getBriefLetters({ brief, role: text.graphic.data });
  const outlineReach = strokeWidth / 2 + stray;
  const contents = letters.length > 0 ? letters : [BLANK_SHEET];
  return isClearOfFlaps({ folds, boxes: contents, outlineReach })
    ? "opened"
    : "received";
}
