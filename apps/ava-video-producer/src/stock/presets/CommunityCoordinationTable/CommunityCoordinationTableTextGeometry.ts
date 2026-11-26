import { propEq } from "@avandar/utils";
import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "./CommunityCoordinationTable.schema";

/** Stock preset identity for Community Coordination Table text slots. */
export const COORDINATION_ITEM = "community-coordination-table";

/** Half-width of unscaled 1 px SVG strokes in Community Coordination Table. */
export const COORDINATION_UNIT_HALF_STROKE = 0.5;

const PERSON_STROKE = 2.5;
const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

/** Scaled stroke half-widths and corner radii for coordination geometry. */
export type CoordinationThemeMetrics = {
  defaultHalf: number;
  emphasisHalf: number;
  outlineHalf: number;
  personStroke: number;
  tableRadius: number;
  chipRadius: number;
};

/** One team marker center coordinate at a single integer frame. */
export type CoordinationMarkerPoint = {
  x: number;
  y: number;
  moved: boolean;
  lift: number;
};

/** Representative hand, handler body, and team marker poses at one frame. */
export type CoordinationFramePose = {
  frame: number;
  handX: number;
  handY: number;
  bodyX: number;
  bodyY: number;
  teamHandX: number;
  teamHandY: number;
  markers: readonly CoordinationMarkerPoint[];
};

/** Geometry diagnostic fields attached to a coordination text slot. */
export type CoordinationSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

type CoordinationDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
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

function _getTeamMarkerAtFrame(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  index: number,
  frame: number,
): CoordinationMarkerPoint {
  const team = input.teams[index];
  const origin = input.places.find(propEq("id", team.initialPlaceId));
  const destination = input.places.find(propEq("id", team.agreedPlaceId));
  if (!origin || !destination) {
    throw new Error(`Missing place for team ${team.id}`);
  }
  const moved = team.initialPlaceId !== team.agreedPlaceId;
  const progress = moved ? _travelRamp(theme, frame, 56, 32) : 0;
  const lift = moved
    ? 36 *
      (_travelRamp(theme, frame, 44, 12) - _travelRamp(theme, frame, 88, 12))
    : 0;
  const placeX = origin.x + (destination.x - origin.x) * progress;
  const placeY = origin.y + (destination.y - origin.y) * progress;
  return {
    x: 340 + placeX * 270 + (index % 2 === 0 ? -8.5 : 8.5),
    y: 160 + placeY * 280 + (index < 2 ? -10.5 : 10.5) - lift,
    moved,
    lift,
  };
}

/** Returns scaled stroke half-widths and corner radii from theme tokens. */
export function getCoordinationThemeMetrics(
  theme: ResolvedVideoTheme,
): CoordinationThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return {
    defaultHalf: scales.stroke(theme.semantic.stroke.default) / 2,
    emphasisHalf: scales.stroke(theme.semantic.stroke.emphasis) / 2,
    outlineHalf: scales.stroke(theme.semantic.stroke.outline) / 2,
    personStroke: scales.stroke(PERSON_STROKE),
    tableRadius: scales.corner(24),
    chipRadius: scales.corner(theme.semantic.corner.chip),
  };
}

/** Creates a non-text neighbor identity for coordination diagnostics. */
export function createCoordinationNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return {
    item: COORDINATION_ITEM,
    slotId,
    fieldPath: [],
    tokenPath,
  };
}

/** Returns rough-box, rough-shape, or uncertified travel easing diagnostics. */
export function getCoordinationSlotDiagnostic(
  options: Readonly<CoordinationDiagnosticOptions>,
): CoordinationSlotDiagnostic | undefined {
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
  if (!motionNeighbor) {
    return undefined;
  }
  return getUncertifiedMotionEasingFromTheme({
    theme,
    kinds: ["travel"],
    neighbors: [motionNeighbor],
  });
}

/** Samples representative, token-handler, and team poses across 180 frames. */
export function getCoordinationTimelineFromTheme(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): CoordinationFramePose[] {
  const movingIndex = input.teams.findIndex((team) => {
    return team.initialPlaceId !== team.agreedPlaceId;
  });
  const destination =
    movingIndex >= 0
      ? input.places.find(propEq("id", input.teams[movingIndex].agreedPlaceId))
      : undefined;
  return LOOP_FRAMES.map((frame) => {
    const markers = input.teams.map((_team, index) => {
      return _getTeamMarkerAtFrame(input, theme, index, frame);
    });
    const pointing = _travelRamp(theme, frame, 24, 12);
    const targetX = destination ? 340 + destination.x * 270 : 370;
    const targetY = destination ? 160 + destination.y * 280 : 485;
    const movedMarker = movingIndex >= 0 ? markers[movingIndex] : undefined;
    const handling = frame >= 44 && frame <= 100 && movedMarker !== undefined;
    return {
      frame,
      handX: 370 + (targetX - 370) * pointing,
      handY: 485 + (targetY - 485) * pointing,
      bodyX: handling ? movedMarker.x + 42 : 612,
      bodyY: handling ? movedMarker.y - 45 : 460,
      teamHandX: handling ? movedMarker.x : 592,
      teamHandY: handling ? movedMarker.y : 475,
      markers,
    };
  });
}

/** Returns the open places that have no agreed team assignment. */
export function getCoordinationOpenPlaces(
  input: Readonly<Input>,
): ReadonlyArray<Readonly<{ place: Input["places"][number]; index: number }>> {
  return input.places.flatMap((place, index) => {
    return input.teams.some(propEq("agreedPlaceId", place.id))
      ? []
      : [{ place, index }];
  });
}
