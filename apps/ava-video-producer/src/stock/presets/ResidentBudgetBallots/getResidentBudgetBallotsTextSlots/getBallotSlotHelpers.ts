import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import {
  getStockSlotLineBounds,
  type StockSlotLineBox,
} from "../../../primitives/getStockSlotLineBounds";
import {
  getStockLabelSlot,
  getStockTextPaint,
} from "../../../primitives/stockTextSlots";
import {
  BALLOT_UNIT_HALF_STROKE,
  RESIDENT_BALLOTS_ITEM,
  type BallotFramePose,
  type BallotMotionKind,
  type BallotThemeMetrics,
} from "../ResidentBudgetBallotsTextGeometry";
import { getBallotPolylinePolygons } from "./getBallotPolylinePolygons";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { BallotObstacle } from "./clearBallotObstacleBands";

/** Seed fields for one wrapped Resident Budget Ballots label slot. */
export type BallotBaseSlotSeed = {
  fieldPath: ReadonlyArray<string | number>;
  text: string;
  x: number;
  y: number;
  width: number;
  fontSize: FitTextSize;
  maxLines: number;
};

/** Rounded container box fields for computing ballot paper corner inset. */
export type BallotPaperBox = {
  width: number;
  height: number;
  radius: number;
  top: number;
};

function _createStaticBox(
  xMin: number,
  xMax: number,
  yMin: number,
  yMax: number,
  motions: readonly BallotMotionKind[],
): BallotObstacle {
  return {
    shape: "box",
    box: { xMin, xMax, yMin, yMax },
    kind: "static",
    motions,
  };
}

function _getBooksObstacles(
  x: number,
  y: number,
  halfStroke: number,
  motions: readonly BallotMotionKind[],
): BallotObstacle[] {
  const tiltedBook = getBallotPolylinePolygons({
    points: [
      { x: x + 10, y: y - 10 },
      { x: x + 20, y: y - 13 },
      { x: x + 27, y: y + 13 },
      { x: x + 17, y: y + 16 },
    ],
    halfStroke,
    kind: "static",
    motions,
    closed: true,
  });
  return [
    _createStaticBox(
      x - 20 - halfStroke,
      x + 5 + halfStroke,
      y - 18 - halfStroke,
      y + 15 + halfStroke,
      motions,
    ),
    ...tiltedBook,
  ];
}

function _getBallotBoxLidObstacles(
  pose: Readonly<BallotFramePose>,
  heavyHalf: number,
  lidMotions: readonly BallotMotionKind[],
): BallotObstacle[] {
  const lidPoints = [
    { x: 420, y: 250 },
    { x: 540, y: 250 - pose.boxLift },
    { x: 540, y: 264 - pose.boxLift },
    { x: 420, y: 264 },
  ];
  return [
    { shape: "polygon", points: lidPoints, kind: "shape", motions: lidMotions },
    ...getBallotPolylinePolygons({
      points: lidPoints,
      halfStroke: BALLOT_UNIT_HALF_STROKE,
      kind: "shape",
      motions: lidMotions,
      closed: true,
    }),
    ...getBallotPolylinePolygons({
      points: [
        { x: 440, y: 257 - pose.boxLift / 6 },
        { x: 520, y: 257 - (pose.boxLift * 5) / 6 },
      ],
      halfStroke: heavyHalf,
      kind: "shape",
      motions: lidMotions,
    }),
  ];
}

/** Creates a normalized wrapped slot without premature diagnostics. */
export function createBallotBaseSlot(
  seed: Readonly<BallotBaseSlotSeed>,
  theme: ResolvedVideoTheme,
): WrappedTextSlot {
  return getStockLabelSlot(
    theme,
    RESIDENT_BALLOTS_ITEM,
    seed.fieldPath,
    seed.text,
    seed.x,
    seed.y,
    seed.width,
    seed.fontSize,
    seed.maxLines,
  );
}

/** Returns true when a slot has only empty or whitespace text. */
export function isBlankBallotSlot(slot: Readonly<TextSlot>): boolean {
  const texts = [slot.text, ...(slot.envelopeTexts ?? [])];
  return texts.every((text) => {
    return text.trim().length === 0;
  });
}

/** Measures per-line stroked bands for wrapped or raw ballot slots. */
export function getBallotSlotLineBands(
  slot: Readonly<TextSlot>,
): StockSlotLineBox[] {
  if (slot.policy === "single-line") {
    const paint = getStockTextPaint(slot);
    return paint ? [paint] : [];
  }
  return getStockSlotLineBounds(slot);
}

/** Returns the horizontal rounded-corner inset for a ballot paper slot. */
export function getBallotPaperInset(
  slot: Readonly<WrappedTextSlot>,
  box: Readonly<BallotPaperBox>,
): number {
  return getRoundedRectInsetFromTextSlot({
    slot,
    width: box.width,
    height: box.height,
    radius: box.radius,
    stroke: BALLOT_UNIT_HALF_STROKE,
    top: box.top,
  });
}

/** Returns stroked obstacles for `ProjectSymbol` (bench, books, garden). */
export function getProjectSymbolObstacles(
  symbol: "bench" | "books" | "garden",
  x: number,
  y: number,
  halfStroke: number,
  motions: readonly BallotMotionKind[],
): BallotObstacle[] {
  if (symbol === "bench") {
    return [
      _createStaticBox(x - 22, x + 22, y - 15 - halfStroke, y + 16, motions),
    ];
  }
  if (symbol === "books") {
    return _getBooksObstacles(x, y, halfStroke, motions);
  }
  return [
    _createStaticBox(
      x - 20 - halfStroke,
      x + 25 + halfStroke,
      y - 16 - halfStroke,
      y + 18 + halfStroke,
      motions,
    ),
  ];
}

/** Returns stroked obstacles for `BallotBox` while `boxOpacity > 0`. */
export function getBallotBoxObstacles(
  pose: Readonly<BallotFramePose>,
  metrics: Readonly<BallotThemeMetrics>,
): BallotObstacle[] {
  if (pose.boxOpacity <= 0) {
    return [];
  }
  const boxMotions: readonly BallotMotionKind[] =
    pose.boxOpacity < 1 ? ["exit"] : [];
  const lidMotions: readonly BallotMotionKind[] = [
    ...(pose.boxLift !== 0 ? (["travel"] as const) : []),
    ...(pose.boxOpacity < 1 ? (["exit"] as const) : []),
  ];
  return [
    {
      shape: "box",
      box: {
        xMin: 420 - BALLOT_UNIT_HALF_STROKE,
        xMax: 540 + BALLOT_UNIT_HALF_STROKE,
        yMin: 250 - BALLOT_UNIT_HALF_STROKE,
        yMax: 314 + BALLOT_UNIT_HALF_STROKE,
      },
      kind: "box",
      motions: boxMotions,
    },
    ..._getBallotBoxLidObstacles(pose, metrics.heavyHalf, lidMotions),
  ];
}

/** Returns resident `PersonGlyph` and `PrivacyScreen` obstacles at one pose. */
export function getBallotResidentObstacles(
  pose: Readonly<BallotFramePose>,
  metrics: Readonly<BallotThemeMetrics>,
): BallotObstacle[] {
  const { personHalf } = metrics;
  const scale = 28 / 48;
  return pose.papers.flatMap((paper) => {
    const personX = paper.sourceX - 10;
    const personBox = _createStaticBox(
      personX - 10 * scale - personHalf,
      personX + 10 * scale + personHalf,
      136 - 21 * scale - personHalf,
      136 + 25 * scale + personHalf,
      [],
    );
    const screenBox: BallotObstacle[] = paper.hasPrivacyScreen
      ? [
          {
            shape: "box",
            box: {
              xMin: paper.sourceX - 2 - BALLOT_UNIT_HALF_STROKE,
              xMax: paper.sourceX + 40 + BALLOT_UNIT_HALF_STROKE,
              yMin: 118 - BALLOT_UNIT_HALF_STROKE,
              yMax: 164 + BALLOT_UNIT_HALF_STROKE,
            },
            kind: "box",
            motions: [],
          },
        ]
      : [];
    return [personBox, ...screenBox];
  });
}

/** Shifts any ballot obstacle vertically by `-deltaY` into slot coords. */
export function shiftBallotObstacleY(
  obstacle: BallotObstacle,
  deltaY: number,
): BallotObstacle {
  if (obstacle.shape === "box") {
    return {
      ...obstacle,
      box: {
        xMin: obstacle.box.xMin,
        xMax: obstacle.box.xMax,
        yMin: obstacle.box.yMin - deltaY,
        yMax: obstacle.box.yMax - deltaY,
      },
    };
  }
  if (obstacle.shape === "polygon") {
    return {
      ...obstacle,
      points: obstacle.points.map((point) => {
        return { x: point.x, y: point.y - deltaY };
      }),
    };
  }
  return { ...obstacle, cy: obstacle.cy - deltaY };
}
