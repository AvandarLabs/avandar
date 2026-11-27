import { propEq } from "@avandar/utils";
import { createVideoMotionScalesFromTokens } from "../../../videoTheme/makeVideoMotionFromTokens/createVideoMotionScalesFromTokens";
import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./StreetShadeInstallation.schema";

/** Stock preset identity for Street Shade Installation text slots. */
export const STREET_SHADE_INSTALLATION_ITEM = "street-shade-installation";

/** Motion easing kinds animating Street Shade Installation geometry. */
export type ShadeMotionKind = "travel";

/** Scaled stroke half-widths for Street Shade Installation geometry. */
export type ShadeThemeMetrics = {
  hairlineHalf: number;
  unitHalf: number;
};

/** Static geometry anchors for one installation footprint on its zone bar. */
export type ShadeInstallationAnchor = {
  index: number;
  zoneIndex: number;
  kind: Input["installations"][number]["kind"];
  x: number;
  y: number;
  finalWidth: number;
};

/** Per-frame installation widths and balance visibility across 180 frames. */
export type ShadeFramePose = {
  frame: number;
  installationWidths: readonly number[];
  balanceVisible: boolean;
};

/** Geometry diagnostic fields attached to a wrapped street shade text slot. */
export type ShadeSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

type ShadeDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionKinds?: readonly ShadeMotionKind[];
  motionNeighbor?: TextSlotIdentity;
};

const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

const UNIT_HALF_STROKE = 0.5;
const FOOTPRINT_START_FRAME = 36;
const FOOTPRINT_STAGGER_FRAMES = 4;
const FOOTPRINT_DURATION_FRAMES = 60;
const BALANCE_REVEAL_FRAME = 108;

/** Returns scaled stroke half-widths for Street Shade Installation shapes. */
export function getShadeThemeMetrics(
  theme: ResolvedVideoTheme,
): ShadeThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return {
    hairlineHalf: scales.stroke(theme.semantic.stroke.hairline) / 2,
    unitHalf: UNIT_HALF_STROKE,
  };
}

/** Computes non-overlapping left/top/final-width anchors per installation. */
export function getShadeInstallationAnchors(
  input: Readonly<Input>,
): ShadeInstallationAnchor[] {
  return input.installations.map((item, index) => {
    const zoneIndex = input.zones.findIndex(propEq("id", item.zoneId));
    const zone = input.zones[zoneIndex];
    const preceding = input.installations
      .slice(0, index)
      .filter(propEq("zoneId", item.zoneId))
      .reduce((sum, prior) => {
        return sum + prior.addedShadeM2;
      }, 0);
    return {
      index,
      zoneIndex,
      kind: item.kind,
      x: 285 + ((zone.existingShadeM2 + preceding) / zone.areaM2) * 600,
      y: 165 + zoneIndex * 65,
      finalWidth: (item.addedShadeM2 / zone.areaM2) * 600,
    };
  });
}

/** Creates a non-text neighbor identity for street shade diagnostics. */
export function createShadeNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: STREET_SHADE_INSTALLATION_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/**
 * Returns differential rough-box, rough-shape, or travel easing diagnostics.
 */
export function getShadeSlotDiagnostic(
  options: Readonly<ShadeDiagnosticOptions>,
): ShadeSlotDiagnostic | undefined {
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

/** Samples installation widths and balance visibility across 180 frames. */
export function getShadeTimelineFromTheme(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): ShadeFramePose[] {
  const { motion } = theme.semantic;
  const { scaleStagger } = createVideoMotionScalesFromTokens(motion);
  const stagger = scaleStagger(FOOTPRINT_STAGGER_FRAMES);
  const revealAuthored = motion.reveal.duration ?? motion.panel;
  const anchors = getShadeInstallationAnchors(input);
  return LOOP_FRAMES.map((frame) => {
    const installationWidths = anchors.map((anchor) => {
      const progress = getMotionEasingProgressFromTheme({
        theme,
        kind: "travel",
        frame,
        startFrame: FOOTPRINT_START_FRAME + anchor.index * stagger,
        authoredFrames: FOOTPRINT_DURATION_FRAMES,
      });
      return anchor.finalWidth * progress;
    });
    const balanceOpacity = getMotionEasingProgressFromTheme({
      theme,
      kind: "reveal",
      frame,
      startFrame: BALANCE_REVEAL_FRAME,
      authoredFrames: revealAuthored,
    });
    return {
      frame,
      installationWidths,
      balanceVisible: input.showAreaBalance && balanceOpacity > 0,
    };
  });
}
