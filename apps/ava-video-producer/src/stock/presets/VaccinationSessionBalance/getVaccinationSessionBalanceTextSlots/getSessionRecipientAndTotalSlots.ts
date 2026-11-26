import { getBoundsClearedOfObstacles } from "../../../primitives/getBoundsClearedOfObstacles";
import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import { getStockSlotLineBounds } from "../../../primitives/getStockSlotLineBounds";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
  getStockTextPaint,
} from "../../../primitives/stockTextSlots";
import { getFontSizeFromStep } from "../../../theme/getFontSizeFromStep";
import {
  SESSION_UNIT_HALF_STROKE,
  VACCINATION_SESSION_ITEM,
  createSessionNeighbor,
  getSessionNativeDataRole,
  getSessionSlotDiagnostic,
  type SessionFramePose,
  type SessionThemeMetrics,
} from "../VaccinationSessionBalanceTextGeometry";
import {
  getSessionOuterObstacles,
  getSessionRecipientObstacles,
} from "./getSessionObstacles";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  SingleLineTextSlot,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { StockObstacleBox } from "../../../primitives/getBoundsClearedOfObstacles";
import type { Input } from "../VaccinationSessionBalance.schema";

const OUTCOMES = ["administered", "remaining", "discarded"] as const;

const CANVAS_EDGES = {
  left: STOCK_TEXT_CANVAS.x,
  top: STOCK_TEXT_CANVAS.y,
  right: STOCK_TEXT_CANVAS.width,
  bottom: STOCK_TEXT_CANVAS.height,
} as const;

function _buildTotalValueSlot(
  theme: ResolvedVideoTheme,
  slotId: string,
  fieldPath: ReadonlyArray<string | number>,
  text: string,
  x: number,
  obstacles: readonly StockObstacleBox[],
): SingleLineTextSlot {
  const role = getSessionNativeDataRole(theme);
  const fontSize = getFontSizeFromStep({
    fontSizes: theme.mantine.fontSizes,
    step: "28",
  });
  const baseSlot: SingleLineTextSlot = {
    item: VACCINATION_SESSION_ITEM,
    slotId,
    fieldPath,
    tokenPath: "text.graphic.data",
    text,
    role,
    fontSize,
    x,
    y: 570,
    width: STOCK_TEXT_CANVAS.width - x,
    anchor: "start",
    policy: "single-line",
    classicValidation: { policy: "unbounded" },
    availableBounds: STOCK_TEXT_CANVAS,
  };
  const paint = getStockTextPaint(baseSlot);
  return {
    ...baseSlot,
    availableBounds: getBoundsClearedOfObstacles({
      bands: paint
        ? [
            {
              xMin: paint.xMin,
              xMax: paint.xMax,
              yMin: paint.yMin,
              yMax: paint.yMax,
            },
          ]
        : [],
      initial: CANVAS_EDGES,
      obstacles,
    }),
    ...getSessionSlotDiagnostic({
      theme,
      motionKinds: ["reveal"],
      motionNeighbor: createSessionNeighbor(
        "totals.reveal",
        "motion.reveal.easing",
      ),
    }),
  };
}

function _buildTotalCaptionSlot(
  theme: ResolvedVideoTheme,
  field: "unit" | "people",
  text: string,
  x: number,
  width: number,
  obstacles: readonly StockObstacleBox[],
): WrappedTextSlot {
  const baseSlot = getStockLabelSlot(
    theme,
    VACCINATION_SESSION_ITEM,
    ["copy", field],
    text,
    x,
    495,
    width,
    12,
    3,
  );
  return {
    ...baseSlot,
    availableBounds: getBoundsClearedOfObstacles({
      bands: getStockSlotLineBounds(baseSlot),
      initial: CANVAS_EDGES,
      obstacles,
    }),
    ...getSessionSlotDiagnostic({
      theme,
      motionKinds: ["reveal"],
      motionNeighbor: createSessionNeighbor(
        "totals.reveal",
        "motion.reveal.easing",
      ),
    }),
  };
}

/** Declares recipient label slots enclosed in the rounded session container. */
export function getSessionRecipientSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  timeline: readonly SessionFramePose[],
  metrics: Readonly<SessionThemeMetrics>,
): WrappedTextSlot[] {
  const diagnostic = getSessionSlotDiagnostic({
    theme,
    boxNeighbor: createSessionNeighbor("session.frame", "sketch.box"),
    motionKinds: ["reveal", "travel"],
    motionNeighbor: createSessionNeighbor(
      "session.motion",
      "motion.travel.easing",
    ),
  });
  return input.recipients.map((recipient, index) => {
    const baseSlot = getStockLabelSlot(
      theme,
      VACCINATION_SESSION_ITEM,
      ["recipients", index, "label"],
      recipient.label,
      290 + (index % 2) * 185,
      240 + Math.floor(index / 2) * 90,
      168,
      12,
      3,
    );
    const half = SESSION_UNIT_HALF_STROKE;
    const inset = getRoundedRectInsetFromTextSlot({
      slot: baseSlot,
      width: 375,
      height: 290,
      radius: metrics.sessionRadius,
      stroke: half,
      top: 180,
    });
    return {
      ...baseSlot,
      availableBounds: getBoundsClearedOfObstacles({
        bands: getStockSlotLineBounds(baseSlot),
        initial: {
          left: 280 + half + inset,
          top: 180 + half,
          right: 655 - half - inset,
          bottom: 470 - half,
        },
        obstacles: getSessionRecipientObstacles(
          timeline,
          input.recipients.length,
          index,
          metrics,
        ),
      }),
      ...diagnostic,
    };
  });
}

/** Declares optional balancing equation and people-served total slots. */
export function getSessionTotalSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  timeline: readonly SessionFramePose[],
  metrics: Readonly<SessionThemeMetrics>,
): TextSlot[] {
  if (!input.showEquation && !input.showPeopleTotal) {
    return [];
  }
  const obstacles = getSessionOuterObstacles(timeline, metrics, true);
  const unitCounts = OUTCOMES.map((outcome) => {
    return input.units.filter((unit) => {
      return unit.outcome === outcome;
    }).length;
  });
  const equationSlots: TextSlot[] = input.showEquation
    ? [
        _buildTotalCaptionSlot(
          theme,
          "unit",
          input.copy.unit,
          32,
          400,
          obstacles,
        ),
        _buildTotalValueSlot(
          theme,
          "totals.equation",
          ["units"],
          `${input.units.length} = ${unitCounts.join(" + ")}`,
          32,
          obstacles,
        ),
      ]
    : [];
  const peopleSlots: TextSlot[] = input.showPeopleTotal
    ? [
        _buildTotalCaptionSlot(
          theme,
          "people",
          input.copy.people,
          540,
          385,
          obstacles,
        ),
        _buildTotalValueSlot(
          theme,
          "totals.people",
          ["recipients"],
          String(input.recipients.length),
          540,
          obstacles,
        ),
      ]
    : [];
  return [...equationSlots, ...peopleSlots];
}
