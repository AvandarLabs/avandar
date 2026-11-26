import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";

/** Stock preset identity for Saved Seed Season Return text slots. */
export const SAVED_SEED_ITEM = "saved-seed-season-return";

/** Half-width of unscaled 1 px SVG strokes in Saved Seed Season Return. */
export const SEED_UNIT_HALF_STROKE = 0.5;

/** Motion easing kinds animating Saved Seed Season Return geometry. */
export type SeedMotionKind = "travel" | "entrance" | "exit";

/** Scaled stroke half-widths and plot corner radius from the active theme. */
export type SeedThemeMetrics = {
  defaultHalf: number;
  emphasisHalf: number;
  personHalf: number;
  plotCornerRadius: number;
};

/** Geometry diagnostic fields attached to a wrapped seed text slot. */
export type SeedSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

type SeedDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionKinds?: readonly SeedMotionKind[];
  motionNeighbor?: TextSlotIdentity;
};

/** Returns scaled stroke half-widths and plot radius from the active theme. */
export function getSeedThemeMetrics(
  theme: ResolvedVideoTheme,
): SeedThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return {
    defaultHalf: scales.stroke(theme.semantic.stroke.default) / 2,
    emphasisHalf: scales.stroke(theme.semantic.stroke.emphasis) / 2,
    personHalf: scales.stroke(2.5) / 2,
    plotCornerRadius: scales.corner(theme.semantic.corner.card),
  };
}

/** Creates a non-text neighbor identity for seed geometry diagnostics. */
export function createSeedNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return { item: SAVED_SEED_ITEM, slotId, fieldPath: [], tokenPath };
}

/** Returns rough-box, rough-shape, or uncertified motion easing diagnostics. */
export function getSeedSlotDiagnostic(
  options: Readonly<SeedDiagnosticOptions>,
): SeedSlotDiagnostic | undefined {
  const {
    theme,
    boxNeighbor,
    shapeNeighbor,
    motionKinds = [],
    motionNeighbor,
  } = options;
  if (boxNeighbor && theme.semantic.sketch.box.roughness > 0) {
    return {
      unsupportedGeometry: "rough-box",
      unsupportedNeighbors: [boxNeighbor],
    };
  }
  if (shapeNeighbor && theme.semantic.sketch.shape.roughness > 0) {
    return {
      unsupportedGeometry: "rough-shape",
      unsupportedNeighbors: [shapeNeighbor],
    };
  }
  if (motionKinds.length === 0 || !motionNeighbor) {
    return undefined;
  }
  return getUncertifiedMotionEasingFromTheme({
    theme,
    kinds: motionKinds,
    neighbors: [motionNeighbor],
  });
}
