import { prop } from "@avandar/utils";
import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import {
  getStockSlotLineBounds,
  type StockSlotLineBox,
} from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
  getStockTextPaint,
  withStockTextClearance,
} from "../../../primitives/stockTextSlots";
import {
  SESSION_UNIT_HALF_STROKE,
  VACCINATION_SESSION_ITEM,
  createSessionNeighbor,
  getSessionSlotDiagnostic,
  getSessionThemeMetrics,
  getSessionTimelineFromTheme,
  type SessionMotionKind,
  type SessionSlotDiagnostic,
  type SessionThemeMetrics,
} from "../VaccinationSessionBalanceTextGeometry";
import {
  clearSessionObstacleBands,
  doesSessionCategoryContribute,
  doesSessionMotionStrictlyTighten,
  type SessionObstacle,
} from "./clearSessionObstacleBands";
import { getSessionClearanceRelations } from "./getSessionClearanceRelations";
import {
  getSessionOuterObstacles,
  getSessionRecipientObstacles,
} from "./getSessionObstacles";
import {
  getSessionRecipientSlots,
  getSessionTotalSlots,
  type SessionBaseSlotEntry,
} from "./getSessionRecipientAndTotalSlots";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../VaccinationSessionBalance.schema";

type SessionClearContext = {
  theme: ResolvedVideoTheme;
  metrics: SessionThemeMetrics;
  headingObstacles: readonly SessionObstacle[];
  totalObstacles: readonly SessionObstacle[];
  recipientObstacles: ReadonlyArray<readonly SessionObstacle[]>;
  metaById: ReadonlyMap<string, Omit<SessionBaseSlotEntry, "slot">>;
};

const MOTION_ORDER: readonly SessionMotionKind[] = [
  "entrance",
  "reveal",
  "travel",
];

function _getSlotBands(slot: Readonly<TextSlot>): StockSlotLineBox[] {
  if (slot.policy === "single-line") {
    const paint = getStockTextPaint(slot);
    return paint ? [paint] : [];
  }
  return getStockSlotLineBounds(slot);
}

function _getRecipientInnerBox(
  slot: Readonly<TextSlot>,
  metrics: Readonly<SessionThemeMetrics>,
): StockTextRectangle {
  const half = SESSION_UNIT_HALF_STROKE;
  const inset = getRoundedRectInsetFromTextSlot({
    slot,
    width: 375,
    height: 290,
    radius: metrics.sessionRadius,
    stroke: half,
    top: 180,
  });
  return {
    x: 280 + half + inset,
    y: 180 + half,
    width: Math.max(0.01, 375 - (half + inset) * 2),
    height: Math.max(0.01, 290 - half * 2),
  };
}

function _createHeadingEntries(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
): SessionBaseSlotEntry[] {
  const specs: ReadonlyArray<
    readonly [
      ReadonlyArray<string | number>,
      string,
      number,
      number,
      number,
      number,
    ]
  > = [
    [["sceneLabel"], input.sceneLabel, 32, 35, 700, 3],
    [["copy", "opening"], input.copy.opening, 32, 100, 210, 4],
    [["copy", "administered"], input.copy.administered, 290, 100, 350, 3],
    [["copy", "remaining"], input.copy.remaining, 700, 120, 225, 4],
    [["copy", "discarded"], input.copy.discarded, 700, 325, 225, 4],
  ];
  return specs.map(([fieldPath, text, x, y, width, maxLines]) => {
    return {
      slot: getStockLabelSlot(
        theme,
        VACCINATION_SESSION_ITEM,
        fieldPath,
        text,
        x,
        y,
        width,
        12,
        maxLines,
      ),
    };
  });
}

function _getCategoryRect(
  bands: readonly StockSlotLineBox[],
  baseRect: Readonly<StockTextRectangle>,
  obstacles: readonly SessionObstacle[],
  kind: "box" | "shape",
): StockTextRectangle {
  return clearSessionObstacleBands(
    bands,
    baseRect,
    obstacles.filter((obstacle) => {
      return obstacle.kind === kind;
    }),
  );
}

function _getTighteningMotions(
  bands: readonly StockSlotLineBox[],
  baseRect: Readonly<StockTextRectangle>,
  allRect: Readonly<StockTextRectangle>,
  obstacles: readonly SessionObstacle[],
): SessionMotionKind[] {
  return MOTION_ORDER.filter((motionKind) => {
    const withoutKind = clearSessionObstacleBands(
      bands,
      baseRect,
      obstacles.filter((obstacle) => {
        return obstacle.motions.every((motion) => {
          return motion !== motionKind;
        });
      }),
    );
    return doesSessionMotionStrictlyTighten(withoutKind, allRect);
  });
}

function _getDifferentialDiagnostic(
  slot: Readonly<TextSlot>,
  meta: Readonly<Omit<SessionBaseSlotEntry, "slot">> | undefined,
  theme: ResolvedVideoTheme,
  bands: readonly StockSlotLineBox[],
  baseRect: Readonly<StockTextRectangle>,
  allRect: Readonly<StockTextRectangle>,
  obstacles: readonly SessionObstacle[],
): SessionSlotDiagnostic | undefined {
  const boxRect = _getCategoryRect(bands, baseRect, obstacles, "box");
  const shapeRect = _getCategoryRect(bands, baseRect, obstacles, "shape");
  const boxContributes =
    meta?.recipientIndex !== undefined ||
    doesSessionCategoryContribute(baseRect, allRect, boxRect);
  const shapeContributes = doesSessionCategoryContribute(
    baseRect,
    allRect,
    shapeRect,
  );
  const motionKinds = _getTighteningMotions(
    bands,
    baseRect,
    allRect,
    obstacles,
  );
  return getSessionSlotDiagnostic({
    theme,
    boxNeighbor: boxContributes
      ? createSessionNeighbor(slot.slotId, "sketch.box")
      : undefined,
    shapeNeighbor: shapeContributes
      ? createSessionNeighbor(slot.slotId, "sketch.shape")
      : undefined,
    motionKinds,
    motionNeighbor:
      motionKinds.length > 0
        ? createSessionNeighbor(slot.slotId, `motion.${motionKinds[0]}.easing`)
        : undefined,
  });
}

function _clearSessionSlot(
  slot: Readonly<TextSlot>,
  context: Readonly<SessionClearContext>,
): TextSlot {
  const meta = context.metaById.get(slot.slotId);
  const initialRect = slot.availableBounds ?? STOCK_TEXT_CANVAS;
  const baseRect =
    meta?.recipientIndex !== undefined
      ? getIntersectedStockBounds(
          initialRect,
          _getRecipientInnerBox(slot, context.metrics),
        )
      : initialRect;
  if (slot.text.trim().length === 0) {
    return {
      ...slot,
      availableBounds: getIntersectedStockBounds(baseRect, baseRect),
    };
  }
  const obstacles =
    meta?.recipientIndex !== undefined
      ? context.recipientObstacles[meta.recipientIndex]
      : meta?.isTotal
        ? context.totalObstacles
        : context.headingObstacles;
  const bands = _getSlotBands(slot);
  const allRect = clearSessionObstacleBands(bands, baseRect, obstacles);
  const diagnostic = _getDifferentialDiagnostic(
    slot,
    meta,
    context.theme,
    bands,
    baseRect,
    allRect,
    obstacles,
  );
  return {
    ...slot,
    availableBounds: getIntersectedStockBounds(allRect, allRect),
    ...(diagnostic ?? {}),
  };
}

function _createClearContext(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  entries: readonly SessionBaseSlotEntry[],
): SessionClearContext {
  const timeline = getSessionTimelineFromTheme(input, theme);
  const metrics = getSessionThemeMetrics(theme);
  return {
    theme,
    metrics,
    headingObstacles: getSessionOuterObstacles(timeline, metrics, false),
    totalObstacles: getSessionOuterObstacles(timeline, metrics, true),
    recipientObstacles: input.recipients.map((_recipient, index) => {
      return getSessionRecipientObstacles(timeline, index, metrics);
    }),
    metaById: new Map(
      entries.map(({ slot, recipientIndex, isTotal }) => {
        return [slot.slotId, { recipientIndex, isTotal }];
      }),
    ),
  };
}

/**
 * Declares all heading, recipient, and conditional balancing-total text slots
 * for `vaccination-session-balance`.
 */
export function getVaccinationSessionBalanceTextSlots({
  input,
  theme,
}: Readonly<{
  input: Input;
  theme: ResolvedVideoTheme;
}>): TextSlot[] {
  const entries = [
    ..._createHeadingEntries(input, theme),
    ...getSessionRecipientSlots(input, theme),
    ...getSessionTotalSlots(input, theme),
  ];
  const context = _createClearContext(input, theme, entries);
  return withStockTextClearance(
    entries.map(prop("slot")),
    getSessionClearanceRelations(input),
  ).map((slot) => {
    return _clearSessionSlot(slot, context);
  });
}
