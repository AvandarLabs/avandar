import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { HULL } from "./envelopeGeometryHelpers";
import type { ReactNode } from "react";

/**
 * The cover is always fully opaque, so it hides the paper beneath it. Its
 * opacity is stated rather than left to the default.
 */
const OPAQUE = 1;

/** Backs the closed flaps over the whole hull, so no gap opens between them. */
export function EnvelopeCover(): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return (
    <rect
      data-opaque-cover="closed"
      x={0}
      y={0}
      {...HULL}
      fill={tokens.color.elevated}
      fillOpacity={OPAQUE}
      opacity={OPAQUE}
    />
  );
}
