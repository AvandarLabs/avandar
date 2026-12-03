import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import { getMaterialEndpointsFromInput } from "./getMaterialEndpointsFromInput";
import { getMaterialItemsFromInput } from "./getMaterialItemsFromInput";
import { MaterialBoundaryShared } from "./MaterialBoundary/MaterialBoundaryShared";
import { MaterialPartsShared } from "./MaterialParts/MaterialPartsShared";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./ComponentMaterialReturn.schema";

/** Stock preset identity for Component Material Return text slots. */
export const MATERIAL_RETURN_ITEM = "component-material-return";

/** Half-width of unscaled 1 px SVG strokes in Component Material Return. */
export const MATERIAL_UNIT_HALF_STROKE = 0.5;

const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

/** Scaled stroke half-widths and corner radii for material return geometry. */
export type MaterialThemeMetrics = {
  defaultHalf: number;
  emphasisHalf: number;
  sourceRadius: number;
  replacementRadius: number;
  shellRadius: number;
};

/** One part's live top-left coordinate at a single integer frame. */
export type MaterialPoint = Readonly<{ x: number; y: number }>;

/** Shell reveals, operator grip, and part coordinates for one frame. */
export type MaterialFramePose = {
  frame: number;
  lidOpen: number;
  quantitiesVisible: boolean;
  operatorX: number;
  operatorY: number;
  parts: readonly MaterialPoint[];
};

/** Geometry diagnostic fields attached to a material return text slot. */
export type MaterialSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

type MaterialDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionKinds?: ReadonlyArray<"reveal" | "travel">;
  motionNeighbor?: TextSlotIdentity;
};

function _travelRamp(
  theme: ResolvedVideoTheme,
  frame: number,
  startFrame: number,
  authoredFrames: number,
): number {
  return getMotionEasingProgressFromTheme({
    theme,
    kind: "travel",
    frame,
    startFrame,
    authoredFrames,
  });
}

function _revealRamp(
  theme: ResolvedVideoTheme,
  frame: number,
  startFrame: number,
): number {
  return getMotionEasingProgressFromTheme({
    theme,
    kind: "reveal",
    frame,
    startFrame,
    authoredFrames:
      theme.semantic.motion.reveal.duration ?? theme.semantic.motion.panel,
  });
}

function _getPartPointAtFrame(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  index: number,
  frame: number,
): MaterialPoint {
  const { source, target } = getMaterialEndpointsFromInput({ input, index });
  const start = 36 + index * 8;
  const lift = _travelRamp(theme, frame, start + 1, 2);
  const travel = _travelRamp(theme, frame, start + 3, 3);
  const land = _travelRamp(theme, frame, start + 6, 2);
  return {
    x: source.x + (target.x - source.x) * travel,
    y:
      frame < start + 6
        ? source.y + (265 - source.y) * lift
        : 265 + (target.y - 265) * land,
  };
}

function _getOperatorAtFrame(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  parts: readonly MaterialPoint[],
  frame: number,
): MaterialPoint {
  const count = parts.length;
  const index = Math.max(0, Math.min(count - 1, Math.floor((frame - 36) / 8)));
  const start = 36 + index * 8;
  const { source } = getMaterialEndpointsFromInput({ input, index });
  const prior =
    index > 0
      ? getMaterialEndpointsFromInput({ input, index: index - 1 }).target
      : { x: 340, y: 265 };
  const withdraw = _travelRamp(theme, frame, start, 0.3);
  const traverse = _travelRamp(theme, frame, start + 0.3, 0.4);
  const approach = _travelRamp(theme, frame, start + 0.7, 0.3);
  const active = parts[index];
  return {
    x: frame < start + 1 ? prior.x + (source.x - prior.x) * traverse : active.x,
    y:
      frame < start + 0.7
        ? prior.y + (265 - prior.y) * withdraw
        : frame < start + 1
          ? 265 + (source.y - 265) * approach
          : active.y,
  };
}

/** Returns scaled stroke half-widths and corner radii for material shapes. */
export function getMaterialThemeMetrics(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): MaterialThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  const rawShellCorner =
    input.assemblyShape === "appliance"
      ? MaterialBoundaryShared.APPLIANCE_CORNER
      : MaterialBoundaryShared.MODULE_CORNER;
  return {
    defaultHalf: scales.stroke(theme.semantic.stroke.default) / 2,
    emphasisHalf: scales.stroke(theme.semantic.stroke.emphasis) / 2,
    sourceRadius: scales.corner(MaterialPartsShared.SOURCE_CORNER),
    replacementRadius: scales.corner(MaterialPartsShared.REPLACEMENT_CORNER),
    shellRadius: scales.corner(rawShellCorner),
  };
}

/** Creates a non-text neighbor identity for material return diagnostics. */
export function createMaterialNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: MATERIAL_RETURN_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Returns rough-box, rough-shape, or uncertified motion easing diagnostics. */
export function getMaterialSlotDiagnostic(
  options: Readonly<MaterialDiagnosticOptions>,
): MaterialSlotDiagnostic | undefined {
  const { theme, boxNeighbor, shapeNeighbor, motionKinds, motionNeighbor } =
    options;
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
  if (!motionKinds || motionKinds.length === 0 || !motionNeighbor) {
    return undefined;
  }
  return getUncertifiedMotionEasingFromTheme({
    theme,
    kinds: motionKinds,
    neighbors: [motionNeighbor],
  });
}

/** Samples shell reveals, operator grip, and part coordinates across frames. */
export function getMaterialTimelineFromTheme(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): MaterialFramePose[] {
  const items = getMaterialItemsFromInput(input);
  return LOOP_FRAMES.map((frame) => {
    const parts = items.map((_item, index) => {
      return _getPartPointAtFrame(input, theme, index, frame);
    });
    const operator = _getOperatorAtFrame(input, theme, parts, frame);
    return {
      frame,
      lidOpen: _revealRamp(theme, frame, 24),
      quantitiesVisible: _revealRamp(theme, frame, 108) > 0,
      operatorX: operator.x,
      operatorY: operator.y,
      parts,
    };
  });
}
