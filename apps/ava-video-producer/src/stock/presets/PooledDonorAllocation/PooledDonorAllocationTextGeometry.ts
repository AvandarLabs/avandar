import { prop } from "@avandar/utils";
import { makeVideoMotionScalesFromTokens } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionScalesFromTokens";
import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  StockTextRectangle,
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { getAllocationIdentitiesFromInput } from "./getAllocationIdentitiesFromInput";
import type { Input } from "./PooledDonorAllocation.schema";

/** Stock preset identity for Pooled Donor Allocation text slots. */
export const ALLOCATION_ITEM = "pooled-donor-allocation";

/** Half of the literal 1 px SVG stroke on pool and envelope shapes. */
export const ALLOCATION_UNIT_HALF_STROKE = 0.5;

/** Scaled stroke half-widths, pool radius, and ordinal size for allocation. */
export type AllocationThemeMetrics = {
  defaultHalf: number;
  outlineHalf: number;
  armHalf: number;
  donorPersonHalf: number;
  coordinatorPersonHalf: number;
  poolRadius: number;
  ordinalFontSize: number;
};

type AllocationEnvelopeGeometry = {
  x: number;
  width: number;
  top: number;
};

/** Authored pool, corridor, and target placement coordinates for one token. */
export type AllocationTokenPlacement = {
  requestIndex: number;
  poolX: number;
  poolY: number;
  targetX: number;
  targetY: number;
  corridorY: number;
};

/** Token pose at one frame in authored viewBox coordinates. */
export type AllocationTokenPose = {
  donorIndex: number;
  unitIndex: number;
  requestId: string | undefined;
  earmarkedRequestId: string | undefined;
  mark: string;
  x: number;
  y: number;
  owner: string;
  arrived: boolean;
};

/** Donor tray pose at one frame in authored viewBox coordinates. */
export type AllocationTrayPose = {
  x: number;
  y: number;
  cosine: number;
  sine: number;
};

/** Coordinator scoop, arm, and body pose at one frame. */
export type AllocationScoopPose = {
  left: number;
  right: number;
  top: number;
  bottom: number;
  bodyX: number;
  bodyY: number;
  handX: number;
  handY: number;
  opacity: number;
};

/** Complete frame state for Pooled Donor Allocation at one loop frame. */
export type AllocationFramePose = {
  frame: number;
  trays: readonly AllocationTrayPose[];
  tokens: readonly AllocationTokenPose[];
  scoop: AllocationScoopPose;
  envelopeClose: number;
  poolRemaining: number;
  arrivedCounts: readonly number[];
};

type AllocationDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionNeighbor: TextSlotIdentity;
};

type AllocationSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

type RawSlotOptions = {
  theme: ResolvedVideoTheme;
  slotId: string;
  fieldPath: ReadonlyArray<string | number>;
  roleName: "secondary" | "value" | "data";
  text: string;
  x: number;
  y: number;
  width: number;
  anchor?: "start" | "middle" | "end";
  fontSize?: number;
  envelopeTexts?: readonly string[];
  availableBounds: StockTextRectangle;
};

/** Returns scaled stroke half-widths, pool corner radius, and ordinal size. */
export function getAllocationThemeMetrics(
  theme: ResolvedVideoTheme,
): AllocationThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return {
    defaultHalf: scales.stroke(theme.semantic.stroke.default) / 2,
    outlineHalf: scales.stroke(theme.semantic.stroke.outline) / 2,
    armHalf: scales.stroke(2.5) / 2,
    donorPersonHalf: (scales.stroke(2.5) / 2) * (26 / 48),
    coordinatorPersonHalf: (scales.stroke(2.5) / 2) * (32 / 48),
    poolRadius: scales.corner(theme.semantic.corner.card),
    ordinalFontSize: Number.parseFloat(theme.mantine.fontSizes["10"]),
  };
}

/** Computes envelope `x`, `width`, and fan-offset `top` for request `index`. */
export function getAllocationEnvelopeGeometry(
  input: Readonly<Input>,
  index: number,
): AllocationEnvelopeGeometry {
  const width = 880 / input.requests.length;
  const offset =
    input.envelopeArrangement === "fan"
      ? Math.abs(index - (input.requests.length - 1) / 2) * 12
      : 0;
  return { x: 40 + index * width, width, top: 425 + offset };
}

/** Creates a non-text neighbor identity for allocation slot diagnostics. */
export function createAllocationNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return { item: ALLOCATION_ITEM, slotId, fieldPath: [], tokenPath };
}

/** Returns rough-profile or uncertified easing diagnostics for a slot. */
export function getAllocationSlotDiagnostic(
  options: Readonly<AllocationDiagnosticOptions>,
): AllocationSlotDiagnostic | undefined {
  const { theme, boxNeighbor, shapeNeighbor, motionNeighbor } = options;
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
  return getUncertifiedMotionEasingFromTheme({
    theme,
    kinds: ["travel", "entrance", "reveal", "exit"],
    neighbors: [motionNeighbor],
  });
}

/** Declares one native-attribute raw SVG text slot for allocation readouts. */
export function createAllocationRawSlot(
  options: Readonly<RawSlotOptions>,
): SingleLineTextSlot {
  const { theme, roleName, fontSize, ...rest } = options;
  const selected = theme.semantic.text.graphic[roleName];
  const role = {
    ...selected,
    fontStyle: undefined,
    letterSpacing: undefined,
    textTransform: undefined,
    fontVariantNumeric: undefined,
    strokeWidth: undefined,
    alpha: 1,
  };
  return {
    item: ALLOCATION_ITEM,
    tokenPath: `text.graphic.${roleName}`,
    role,
    fontSize: fontSize ?? role.fontSize,
    policy: "single-line",
    classicValidation: { policy: "unbounded" },
    ...rest,
  };
}

/** Computes each token's authored pool, corridor, and request coordinates. */
export function getAllocationTokenPlacement(
  input: Readonly<Input>,
  identities: ReadonlyArray<
    ReturnType<typeof getAllocationIdentitiesFromInput>[number]
  >,
  index: number,
): AllocationTokenPlacement {
  const token = identities[index];
  const destinations: Array<string | undefined> = [
    ...input.requests.map(prop("id")),
    undefined,
  ];
  const groupIndex = destinations.indexOf(token.requestId ?? undefined);
  const counts = destinations.map((id) => {
    return identities.filter((candidate) => {
      return (candidate.requestId ?? undefined) === id;
    }).length;
  });
  const precedingColumns = counts.slice(0, groupIndex).reduce((sum, count) => {
    return sum + Math.min(7, count);
  }, 0);
  const ordinal = identities.slice(0, index).filter((candidate) => {
    return candidate.requestId === token.requestId;
  }).length;
  const column = ordinal % 7;
  const row = Math.floor(ordinal / 7);
  const fanOffset =
    input.envelopeArrangement === "fan"
      ? Math.abs(groupIndex - (input.requests.length - 1) / 2) * 12
      : 0;
  return {
    requestIndex: groupIndex,
    poolX: 280 + precedingColumns * 36 + groupIndex * 20 + column * 36,
    poolY: 308 - row * 38,
    targetX: 60 + groupIndex * (880 / input.requests.length) + column * 36,
    targetY: 400 + fanOffset - row * 38,
    corridorY: 400 - row * 38,
  };
}

/** Evaluates a theme ramp progress value for allocation motion timelines. */
export function getAllocationProgress(
  theme: ResolvedVideoTheme,
  kind: "travel" | "entrance" | "reveal" | "exit",
  frame: number,
  startFrame: number,
  authoredFrames: number,
): number {
  return getMotionEasingProgressFromTheme({
    theme,
    kind,
    frame,
    startFrame,
    authoredFrames,
  });
}

/** Returns scaled stagger step in frames using the theme's motion scale. */
export function getAllocationScaledStagger(
  theme: ResolvedVideoTheme,
  authoredFrames: number,
): number {
  return makeVideoMotionScalesFromTokens(theme.semantic.motion).scaleStagger(
    authoredFrames,
  );
}
