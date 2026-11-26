import { propEq } from "@avandar/utils";
import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./ClassroomAccessRearrangement.schema";

/** Stock preset identity for Classroom Access Rearrangement text slots. */
export const CLASSROOM_ACCESS_ITEM = "classroom-access-rearrangement";

/** 2D point in authored 960x600 classroom coordinates. */
export type ClassroomPoint = {
  x: number;
  y: number;
};

/** Scaled radii and half-stroke widths derived from the active video theme. */
export type ClassroomThemeMetrics = {
  boardRadius: number;
  hairlineHalfStroke: number;
  defaultHalfStroke: number;
  emphasisHalfStroke: number;
  personHalfStroke: number;
};

/** Furniture, table rotation, board stroke, and learner poses at one frame. */
export type ClassroomFramePose = {
  frame: number;
  progress: number;
  boardHalfStroke: number;
  tableAngleDeg: number;
  approachTraceVisible: boolean;
  desks: readonly ClassroomPoint[];
  learners: readonly ClassroomPoint[];
};

type ClassroomDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  includeTravelGuard?: boolean;
  motionNeighbor?: TextSlotIdentity;
};

type ClassroomSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

const ENTERING_LANES = [210, 550, 600] as const;

function _mix(progress: number, fromValue: number, toValue: number): number {
  return fromValue + (toValue - fromValue) * progress;
}

function _travel(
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

function _getSeatedPosition(
  index: number,
  frame: number,
  theme: ResolvedVideoTheme,
): ClassroomPoint {
  const column = index % 3;
  const startY = _mix(_travel(theme, frame, 36, 24), 250, 225);
  const progress = _travel(theme, frame, 88, theme.semantic.motion.whip);
  return {
    x: _mix(progress, 110 + index * 90, 210 + column * 170),
    y: _mix(progress, startY, 280),
  };
}

function _getEnteringPosition(
  index: number,
  frame: number,
  theme: ResolvedVideoTheme,
): ClassroomPoint {
  const { press, chip } = theme.semantic.motion;
  const column = index % 3;
  const laneX = _mix(
    _travel(theme, frame, 80, press),
    110 + index * 90,
    ENTERING_LANES[column],
  );
  const startY = _mix(_travel(theme, frame, 76, press), 250, 285);
  return {
    x: _mix(_travel(theme, frame, 90, chip), laneX, 210 + column * 170),
    y: _mix(_travel(theme, frame, 84, chip), startY, 450),
  };
}

function _applyHorseshoePosition(
  index: number,
  frame: number,
  theme: ResolvedVideoTheme,
  base: Readonly<ClassroomPoint>,
): ClassroomPoint {
  const { press } = theme.semantic.motion;
  if (index === 0 || index === 1) {
    const midX = _mix(
      _travel(theme, frame, 96, press),
      base.x,
      index === 0 ? 200 : 250,
    );
    return {
      x: _mix(_travel(theme, frame, 104, press), midX, 210),
      y:
        index === 1
          ? _mix(_travel(theme, frame, 100, press), base.y, 365)
          : base.y,
    };
  }
  const backProgress = _travel(theme, frame, 96, 12);
  if (index === 3 || index === 4) {
    return {
      x: _mix(backProgress, base.x, index === 3 ? 290 : 470),
      y: base.y,
    };
  }
  return index === 5 ? { x: base.x, y: _mix(backProgress, base.y, 365) } : base;
}

function _getLearnerPosition(
  input: Readonly<Input>,
  index: number,
  frame: number,
  theme: ResolvedVideoTheme,
): ClassroomPoint {
  const base =
    index < 3
      ? _getSeatedPosition(index, frame, theme)
      : _getEnteringPosition(index, frame, theme);
  return input.resolvedLayout === "open-horseshoe"
    ? _applyHorseshoePosition(index, frame, theme, base)
    : base;
}

/** Returns true when `input.adaptations` includes `kind`. */
export function hasClassroomAdaptation(
  input: Readonly<Input>,
  kind: Input["adaptations"][number]["kind"],
): boolean {
  return input.adaptations.some(propEq("kind", kind));
}

/** Returns scaled board corner radius and stroke half-widths from `theme`. */
export function getClassroomThemeMetrics(
  theme: ResolvedVideoTheme,
): ClassroomThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  const { stroke, corner } = theme.semantic;
  return {
    boardRadius: scales.corner(corner.cell),
    hairlineHalfStroke: scales.stroke(stroke.hairline) / 2,
    defaultHalfStroke: scales.stroke(stroke.default) / 2,
    emphasisHalfStroke: scales.stroke(stroke.emphasis) / 2,
    personHalfStroke: scales.stroke(2.5) / 2,
  };
}

/** Creates a non-text neighbor identity for Classroom Access diagnostics. */
export function createClassroomNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: CLASSROOM_ACCESS_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Returns rough-profile or uncertified travel easing diagnostics. */
export function getClassroomSlotDiagnostic(
  options: Readonly<ClassroomDiagnosticOptions>,
): ClassroomSlotDiagnostic | undefined {
  const {
    theme,
    boxNeighbor,
    shapeNeighbor,
    includeTravelGuard = false,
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
  if (!includeTravelGuard || !motionNeighbor) {
    return undefined;
  }
  return getUncertifiedMotionEasingFromTheme({
    theme,
    kinds: ["travel"],
    neighbors: [motionNeighbor],
  });
}

/** Samples desk, table, board stroke, and learner poses across 180 frames. */
export function getClassroomTimelineFromTheme(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): ClassroomFramePose[] {
  const hasTable = hasClassroomAdaptation(input, "shared-table");
  const hasBoard = hasClassroomAdaptation(input, "large-print-board");
  const shapeScales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  const { hairline, emphasis } = theme.semantic.stroke;
  return LOOP_FRAMES.map((frame) => {
    const progress = _travel(theme, frame, 36, 36);
    const boardStroke = _mix(hasBoard ? progress : 0, hairline, emphasis);
    return {
      frame,
      progress,
      boardHalfStroke: shapeScales.stroke(boardStroke) / 2,
      tableAngleDeg: hasTable ? _mix(progress, -12, 0) : -12,
      approachTraceVisible: input.showApproachTrace && progress > 0,
      desks: [0, 1, 2, 3].map((index) => {
        return {
          x: _mix(progress, 230 + index * 95, index < 2 ? 65 : 625),
          y: _mix(progress, 335, index % 2 ? 425 : 335),
        };
      }),
      learners: input.learners.map((_learner, index) => {
        return _getLearnerPosition(input, index, frame, theme);
      }),
    };
  });
}
