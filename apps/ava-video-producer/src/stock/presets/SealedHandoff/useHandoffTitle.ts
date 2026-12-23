import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { isClearOfFlaps, isOnTray } from "./envelopeGeometry";
import { getBriefLetters } from "./getBriefLetters";
import { useEnvelopeLineWidth } from "./useEnvelopeLineWidth";
import type { Input } from "./SealedHandoff.schema";
import type { HandoffPhases } from "./useHandoffPhases";

/** What the envelope has come to. Each one names a title of the input. */
export type HandoffTitle = "contents" | "covered" | "received" | "opened";

/** How far a `SteadyShape` drawn by hand may leave its edge. */
const MAX_STRAY = 1.5;

/**
 * Names the furthest thing the envelope has come to on a frame. It is received
 * once its outline touches the tray's, and opened once no flap, outline
 * included, covers a letter of the brief.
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
  return isClearOfFlaps({ folds, letters, outlineReach })
    ? "opened"
    : "received";
}
