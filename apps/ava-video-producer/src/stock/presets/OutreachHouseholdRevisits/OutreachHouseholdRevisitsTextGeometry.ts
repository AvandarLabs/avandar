import { makeVideoShapeScalesFromSemanticTokens } from "../../../videoTheme/makeVideoShapeScalesFromSemanticTokens/makeVideoShapeScalesFromSemanticTokens";
import { getMotionEasingProgressFromTheme } from "../../primitives/getMotionEasingProgressFromTheme";
import { getUncertifiedMotionEasingFromTheme } from "../../primitives/getUncertifiedMotionEasingFromTheme";
import { getStockTextPaint } from "../../primitives/stockTextSlots";
import type { ResolvedVideoTheme } from "../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextSlotIdentity,
  WrappedTextSlot,
} from "../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockObstacleBox } from "../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "./OutreachHouseholdRevisits.schema";

/** Stock preset identity for Outreach Household Revisits text slots. */
export const OUTREACH_ITEM = "outreach-household-revisits";
/** Half stroke width of default 1 px SVG leader paths in this preset. */
export const OUTREACH_STROKE_HALF = 0.5;
/** Ordered ledger row keys matching `OutreachLedger` column indices. */
export const OUTREACH_LEDGER_KEYS = [
  "visits",
  "visited",
  "contacted",
  "noContact",
  "unvisited",
  "denominator",
] as const;

/** Ledger key union for `OutreachHouseholdRevisits`. */
export type OutreachLedgerKey = (typeof OUTREACH_LEDGER_KEYS)[number];

/** Scaled outline, emphasis, and worker stroke halves from the theme. */
export type OutreachThemeMetrics = {
  outlineStrokeHalf: number;
  emphasisStrokeHalf: number;
  personStrokeHalf: number;
};

/** Outreach worker anchor position sampled at one loop frame. */
export type OutreachFramePose = {
  frame: number;
  x: number;
  y: number;
};

/** Final settled value and all distinct animated strings for one ledger row. */
export type OutreachLedgerEnvelope = {
  finalValue: string;
  envelopeTexts: string[];
};

type OutreachDiagnosticOptions = {
  theme: ResolvedVideoTheme;
  shapeNeighbor?: TextSlotIdentity;
  motionNeighbor?: TextSlotIdentity;
};

type OutreachSlotDiagnostic = Pick<
  WrappedTextSlot,
  "unsupportedGeometry" | "unsupportedGeometryField" | "unsupportedNeighbors"
>;

const LOOP_FRAMES = Array.from({ length: 180 }, (_unused, frame) => {
  return frame;
});
const ROOF_SLOPE_LENGTH = Math.hypot(18, 17);

/** Returns scaled house and worker stroke halves from the active theme. */
export function getOutreachThemeMetrics(
  theme: ResolvedVideoTheme,
): OutreachThemeMetrics {
  const scales = makeVideoShapeScalesFromSemanticTokens(theme.semantic);
  return {
    outlineStrokeHalf: scales.stroke(theme.semantic.stroke.outline) / 2,
    emphasisStrokeHalf: scales.stroke(theme.semantic.stroke.emphasis) / 2,
    personStrokeHalf: scales.stroke(2.5) / 2,
  };
}

/** Projects one normalized household coordinate into authored viewBox units. */
export function getOutreachHouseholdPoint(
  household: Readonly<Input["households"][number]>,
): { x: number; y: number } {
  return { x: 80 + household.x * 480, y: 120 + household.y * 270 };
}

/** Returns the maximum stroke half a household outline uses across the loop. */
export function getOutreachHouseholdMaxStrokeHalf(
  input: Readonly<Input>,
  householdId: string,
  metrics: Readonly<OutreachThemeMetrics>,
): number {
  const everContacted = input.visits.some((visit) => {
    return visit.householdId === householdId && visit.contacted;
  });
  return everContacted
    ? Math.max(metrics.outlineStrokeHalf, metrics.emphasisStrokeHalf)
    : metrics.outlineStrokeHalf;
}

/** Creates a non-text neighbor identity for outreach diagnostics. */
export function createOutreachNeighbor(
  slotId: string,
  tokenPath: string,
): TextSlotIdentity {
  return { item: OUTREACH_ITEM, slotId, fieldPath: [], tokenPath };
}

/** Returns rough-shape or uncertified travel easing diagnostics. */
export function getOutreachSlotDiagnostic({
  theme,
  shapeNeighbor,
  motionNeighbor,
}: Readonly<OutreachDiagnosticOptions>): OutreachSlotDiagnostic | undefined {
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

/** Returns outer bounding box of one house pentagon including roof miter. */
export function getOutreachHouseOuterBox(
  point: Readonly<{ x: number; y: number }>,
  strokeHalf: number,
): StockObstacleBox {
  const roofMiterUp = (strokeHalf * ROOF_SLOPE_LENGTH) / 18;
  return {
    xMin: point.x - 18 - strokeHalf,
    xMax: point.x + 18 + strokeHalf,
    yMin: point.y - 20 - roofMiterUp,
    yMax: point.y + 20 + strokeHalf,
  };
}

/**
 * Returns the inner rectangle of one house pentagon available to its map index
 * digit, clearing the sloped roof stroke and optional bottom visit stamps.
 */
export function getOutreachHouseInnerBounds(
  point: Readonly<{ x: number; y: number }>,
  strokeHalf: number,
  slot: Readonly<WrappedTextSlot>,
  hasVisibleStamps: boolean,
): StockTextRectangle {
  const paint = getStockTextPaint(slot);
  const topY = paint ? paint.yMin : point.y - 10;
  const innerApexY = point.y - 20 + (strokeHalf * ROOF_SLOPE_LENGTH) / 18;
  const wallHalf = Math.max(0, 18 - strokeHalf);
  const roofHalf =
    topY < point.y - 3
      ? Math.max(
          0,
          ((topY - (point.y - 20)) * 18) / 17 -
            (strokeHalf * ROOF_SLOPE_LENGTH) / 17,
        )
      : wallHalf;
  const innerHalf = Math.min(wallHalf, roofHalf);
  const innerBottom = hasVisibleStamps
    ? point.y + 11
    : point.y + 20 - strokeHalf;
  return {
    x: point.x - innerHalf,
    y: innerApexY,
    width: Math.max(0.01, innerHalf * 2),
    height: Math.max(0.01, innerBottom - innerApexY),
  };
}

/** Samples outreach worker coordinates across all 180 loop frames. */
export function getOutreachTimelineFromTheme(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): OutreachFramePose[] {
  const duration = 72 / input.visits.length;
  const pointById = new Map(
    input.households.map((household) => {
      return [household.id, getOutreachHouseholdPoint(household)];
    }),
  );
  return LOOP_FRAMES.map((frame) => {
    const eventIndex = Math.min(
      input.visits.length - 1,
      Math.max(0, Math.floor((frame - 36) / duration)),
    );
    const target = pointById.get(input.visits[eventIndex].householdId) ?? {
      x: 70,
      y: 380,
    };
    const previous =
      eventIndex > 0
        ? (pointById.get(input.visits[eventIndex - 1].householdId) ?? {
            x: 70,
            y: 380,
          })
        : { x: 70, y: 380 };
    const progress = getMotionEasingProgressFromTheme({
      theme,
      kind: "travel",
      frame,
      startFrame: 36 + eventIndex * duration,
      authoredFrames: duration * theme.semantic.motion.tempo,
    });
    return {
      frame,
      x: previous.x + (target.x - previous.x) * progress,
      y: previous.y + (target.y - previous.y) * progress,
    };
  });
}

/** Returns worker glyph bounding boxes across every sampled loop frame. */
export function getOutreachWorkerBoxes(
  timeline: readonly OutreachFramePose[],
  personStrokeHalf: number,
): StockObstacleBox[] {
  const scale = 26 / 48;
  return timeline.map((pose) => {
    return {
      xMin: pose.x - 29 - (12 + personStrokeHalf) * scale,
      xMax: pose.x - 29 + (19 + personStrokeHalf) * scale,
      yMin: pose.y - 3 - (21 + personStrokeHalf) * scale,
      yMax: pose.y - 3 + (23 + personStrokeHalf) * scale,
    };
  });
}

function _getLedgerStateAtVisitCount(
  input: Readonly<Input>,
  count: number,
): Record<OutreachLedgerKey, string> {
  const completed = input.visits.slice(0, count);
  const visited = new Set(
    completed.map((visit) => {
      return visit.householdId;
    }),
  );
  const contacted = new Set(
    completed
      .filter((visit) => {
        return visit.contacted;
      })
      .map((visit) => {
        return visit.householdId;
      }),
  );
  return {
    visits: String(completed.length),
    visited: String(visited.size),
    contacted: String(contacted.size),
    noContact: String(visited.size - contacted.size),
    unvisited: String(input.households.length - visited.size),
    denominator: String(input.households.length),
  };
}

/** Computes final value and full animated witness set per ledger column. */
export function getOutreachLedgerEnvelopes(
  input: Readonly<Input>,
): Record<OutreachLedgerKey, OutreachLedgerEnvelope> {
  const states = Array.from(
    { length: input.visits.length + 1 },
    (_unused, count) => {
      return _getLedgerStateAtVisitCount(input, count);
    },
  );
  const finalState = states[states.length - 1];
  const entries = OUTREACH_LEDGER_KEYS.map((key) => {
    const distinct = [
      ...new Set(
        states.map((state) => {
          return state[key];
        }),
      ),
    ];
    return [key, { finalValue: finalState[key], envelopeTexts: distinct }];
  });
  return Object.fromEntries(entries) as Record<
    OutreachLedgerKey,
    OutreachLedgerEnvelope
  >;
}
