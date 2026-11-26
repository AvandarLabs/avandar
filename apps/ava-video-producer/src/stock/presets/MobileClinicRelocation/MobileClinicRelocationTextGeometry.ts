import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockObstacleBox } from "../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "./MobileClinicRelocation.schema";

/** Stock preset identity for Mobile Clinic Relocation text slots. */
export const MOBILE_CLINIC_ITEM = "mobile-clinic-relocation";
/** Half stroke width of default 1 px SVG lines, circles, and slot tabs. */
export const MOBILE_CLINIC_STROKE_HALF = 0.5;
/** Ordered ledger row keys matching `ClinicLedger` column indices. */
export const MOBILE_CLINIC_LEDGER_KEYS = [
  "people",
  "booked",
  "unbooked",
  "slots",
  "open",
] as const;

/** Scaled stroke halves derived from the active video theme. */
export type MobileClinicThemeMetrics = {
  routeStrokeHalf: number;
  vehicleStrokeHalf: number;
  personStrokeHalf: number;
};

/** Vehicle center and awning extension sampled at one loop frame. */
export type MobileClinicFramePose = {
  frame: number;
  x: number;
  y: number;
  awning: number;
};

type MobileClinicDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  boxNeighbor?: TextSlotIdentity;
  shapeNeighbor?: TextSlotIdentity;
  motionKinds?: ReadonlyArray<"travel" | "exit" | "entrance">;
  motionNeighbor?: TextSlotIdentity;
};

type MobileClinicSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});

/** Returns scaled route, vehicle, and person stroke halves from the theme. */
export function getMobileClinicThemeMetrics(
  theme: ResolvedVideoTheme,
): MobileClinicThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return {
    routeStrokeHalf: scales.stroke(18) / 2,
    vehicleStrokeHalf: scales.stroke(theme.semantic.stroke.default) / 2,
    personStrokeHalf: scales.stroke(2.5) / 2,
  };
}

/** Projects one normalized site coordinate into authored viewBox units. */
export function getMobileClinicSitePoint(
  site: Readonly<Input["sites"][number]>,
): { x: number; y: number } {
  return { x: 70 + site.x * 430, y: 125 + site.y * 200 };
}

/** Creates a non-text neighbor identity for mobile clinic diagnostics. */
export function createMobileClinicNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return { item: MOBILE_CLINIC_ITEM, slotId, fieldPath: [], tokenPath };
}

/** Returns rough-box, rough-shape, or uncertified motion diagnostics. */
export function getMobileClinicSlotDiagnostic({
  theme,
  boxNeighbor,
  shapeNeighbor,
  motionKinds,
  motionNeighbor,
}: Readonly<MobileClinicDiagnosticOptions>):
  | MobileClinicSlotDiagnostic
  | undefined {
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

/** Samples vehicle translation and awning opening across 180 loop frames. */
export function getMobileClinicTimelineFromTheme(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): MobileClinicFramePose[] {
  const start = getMobileClinicSitePoint(input.sites[0]);
  const end = getMobileClinicSitePoint(input.sites[1]);
  const panelFrames = theme.semantic.motion.panel;
  return LOOP_FRAMES.map((frame) => {
    const progress = getMotionEasingProgressFromTheme({
      theme,
      kind: "travel",
      frame,
      startFrame: 50,
      authoredFrames: 46,
    });
    const fold = getMotionEasingProgressFromTheme({
      theme,
      kind: "exit",
      frame,
      startFrame: 41,
      authoredFrames: panelFrames,
    });
    const unfold = getMotionEasingProgressFromTheme({
      theme,
      kind: "entrance",
      frame,
      startFrame: 96,
      authoredFrames: 17,
    });
    return {
      frame,
      x: start.x + (end.x - start.x) * progress,
      y: start.y + (end.y - start.y) * progress,
      awning: 1 - fold + unfold,
    };
  });
}

function _getVehicleObstacleBoxes(
  metrics: Readonly<MobileClinicThemeMetrics>,
  timeline: readonly MobileClinicFramePose[],
): StockObstacleBox[] {
  return timeline.map((pose) => {
    const awning = Math.max(0, pose.awning);
    return {
      xMin:
        pose.x + Math.min(-42 - metrics.vehicleStrokeHalf, -42 - awning * 10),
      xMax: pose.x + Math.max(42 + metrics.vehicleStrokeHalf, 20 + awning * 10),
      yMin:
        pose.y + Math.min(-21 - metrics.vehicleStrokeHalf, -22 - awning * 22),
      yMax:
        pose.y +
        Math.max(
          18 + metrics.vehicleStrokeHalf,
          27 + MOBILE_CLINIC_STROKE_HALF,
        ),
    };
  });
}

function _getOneBookingSegments(
  personIndex: number,
  slotIndex: number,
): StockObstacleBox[] {
  const half = MOBILE_CLINIC_STROKE_HALF;
  const startX = 62 + personIndex * 114 + 12;
  const laneX = 617 + slotIndex * 2;
  const laneY =
    personIndex < 5 ? 384 + personIndex * 3 : 398 + (personIndex - 5) * 2;
  const slotY = 160 + slotIndex * 44;
  return [
    {
      xMin: startX - half,
      xMax: startX + half,
      yMin: laneY - half,
      yMax: 418 + half,
    },
    {
      xMin: Math.min(startX, laneX) - half,
      xMax: Math.max(startX, laneX) + half,
      yMin: laneY - half,
      yMax: laneY + half,
    },
    {
      xMin: laneX - half,
      xMax: laneX + half,
      yMin: Math.min(laneY, slotY) - half,
      yMax: Math.max(laneY, slotY) + half,
    },
    {
      xMin: laneX - half,
      xMax: 642 + half,
      yMin: slotY - half,
      yMax: slotY + half,
    },
  ];
}

/** Returns static and animated map obstacle boxes across all loop frames. */
export function getMobileClinicMapObstacles(
  input: Readonly<Input>,
  metrics: Readonly<MobileClinicThemeMetrics>,
  timeline: readonly MobileClinicFramePose[],
): StockObstacleBox[] {
  const pts = input.sites.map(getMobileClinicSitePoint);
  const half = MOBILE_CLINIC_STROKE_HALF;
  const globe: StockObstacleBox[] =
    input.view === "globe-to-local"
      ? [
          {
            xMin: 565 - 35 - half,
            xMax: 565 + 35 + half,
            yMin: 136 - 35 - half,
            yMax: 136 + 35 + half,
          },
        ]
      : [];
  const routeBox: StockObstacleBox = {
    xMin: Math.min(pts[0].x, pts[1].x) - metrics.routeStrokeHalf,
    xMax: Math.max(pts[0].x, pts[1].x) + metrics.routeStrokeHalf,
    yMin: Math.min(pts[0].y, pts[1].y) - metrics.routeStrokeHalf,
    yMax: Math.max(pts[0].y, pts[1].y) + metrics.routeStrokeHalf,
  };
  const leaders = pts.map((pt, index) => {
    const labelY = 190 + index * 70;
    return {
      xMin: Math.min(490, pt.x) - half,
      xMax: Math.max(490, pt.x) + half,
      yMin: Math.min(labelY, pt.y) - half,
      yMax: Math.max(labelY, pt.y) + half,
    };
  });
  return [
    ...globe,
    routeBox,
    ...leaders,
    ..._getVehicleObstacleBoxes(metrics, timeline),
  ];
}

/** Returns orthogonal booking connector segment boxes for all booked people. */
export function getMobileClinicBookingObstacles(
  input: Readonly<Input>,
): StockObstacleBox[] {
  return input.people.flatMap((person, personIndex) => {
    if (person.slotId === null) {
      return [];
    }
    const slotIndex = input.slots.findIndex((slot) => {
      return slot.id === person.slotId;
    });
    return slotIndex < 0 ? [] : _getOneBookingSegments(personIndex, slotIndex);
  });
}

/** Returns slot tab boxes and person glyph boxes for clearance checks. */
export function getMobileClinicSlotAndPersonObstacles(
  input: Readonly<Input>,
  personStrokeHalf: number,
): { slotTabs: StockObstacleBox[]; peopleGlyphs: StockObstacleBox[] } {
  const half = MOBILE_CLINIC_STROKE_HALF;
  const slotTabs = input.slots.map((_slot, index) => {
    return {
      xMin: 630 - half,
      xMax: 660 + half,
      yMin: 145 + index * 44 - half,
      yMax: 175 + index * 44 + half,
    };
  });
  const scale = 25 / 48;
  const peopleGlyphs = input.people.map((_person, index) => {
    const x = 62 + index * 114;
    return {
      xMin: x - (10 + personStrokeHalf) * scale,
      xMax: x + (10 + personStrokeHalf) * scale,
      yMin: 418 - (21 + personStrokeHalf) * scale,
      yMax: 418 + (25 + personStrokeHalf) * scale,
    };
  });
  return { slotTabs, peopleGlyphs };
}
