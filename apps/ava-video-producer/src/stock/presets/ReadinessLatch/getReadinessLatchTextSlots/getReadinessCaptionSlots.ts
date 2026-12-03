import { prop } from "@avandar/utils";
import {
  getStockLabelSlot,
  STOCK_TEXT_CANVAS,
  withStockTextClearance,
  type StockTextNeighbors,
} from "../../../primitives/stockTextSlots";
import {
  createReadinessBounds,
  createReadinessNeighbor,
  doReadinessIntervalsOverlap,
  getReadinessSlotDiagnostic,
  getReadinessVerticalBands,
  READINESS_ITEM,
  type ReadinessFramePose,
  type ReadinessThemeMetrics,
} from "../ReadinessLatchTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  TextSlot,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { Input } from "../ReadinessLatch.schema";

function _getCaptionBounds(
  slot: WrappedTextSlot,
  horizontal: boolean,
  poses: readonly ReadinessFramePose[],
  metrics: Readonly<ReadinessThemeMetrics>,
): StockTextRectangle {
  const bands = getReadinessVerticalBands(slot);
  const { defaultHalf, gateHalf } = metrics;
  const top = poses.reduce((currentTop, pose) => {
    return bands.reduce((updatedTop, band) => {
      const resultLimit =
        pose.resultVisible &&
        doReadinessIntervalsOverlap(
          band.xMin,
          band.xMax,
          pose.centerX - 124 - defaultHalf,
          pose.centerX + 124 + defaultHalf,
        )
          ? Math.max(updatedTop, pose.centerY + 32 + defaultHalf)
          : updatedTop;
      const gateLimit =
        horizontal &&
        pose.gateVisible &&
        doReadinessIntervalsOverlap(
          band.xMin,
          band.xMax,
          650 - gateHalf,
          650 + gateHalf,
        )
          ? Math.max(resultLimit, 548)
          : resultLimit;
      return gateLimit;
    }, currentTop);
  }, 0);
  return createReadinessBounds({
    left: 0,
    top,
    right: STOCK_TEXT_CANVAS.width,
    bottom: STOCK_TEXT_CANVAS.height,
  });
}

function _createCaptionSlot(
  theme: ResolvedVideoTheme,
  field: "held" | "released" | "example",
  text: string,
  y: number,
  fontSize: FitTextSize,
  horizontal: boolean,
  allReady: boolean,
  poses: readonly ReadinessFramePose[],
  metrics: Readonly<ReadinessThemeMetrics>,
): WrappedTextSlot {
  const base: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      READINESS_ITEM,
      ["copy", field],
      text,
      480,
      y,
      850,
      fontSize,
      2,
    ),
    anchor: "middle",
  };
  const diagnostic =
    field !== "example"
      ? getReadinessSlotDiagnostic({
          theme,
          boxNeighbor: createReadinessNeighbor("result.box", "sketch.box"),
          shapeNeighbor: horizontal
            ? createReadinessNeighbor("gate.after", "sketch.shape")
            : undefined,
          motionKinds: allReady ? ["travel"] : undefined,
          motionNeighbor: allReady
            ? createReadinessNeighbor("result.release", "motion.travel.easing")
            : undefined,
        })
      : undefined;
  return {
    ...base,
    availableBounds: _getCaptionBounds(base, horizontal, poses, metrics),
    ...diagnostic,
  };
}

/**
 * Declares bottom state (`copy.held`, conditional `copy.released`) and
 * `copy.example` captions for `getReadinessLatchTextSlots`.
 */
export function getReadinessCaptionSlots(
  input: Readonly<Input>,
  theme: ResolvedVideoTheme,
  poses: readonly ReadinessFramePose[],
  metrics: Readonly<ReadinessThemeMetrics>,
): TextSlot[] {
  const horizontal = input.orientation === "horizontal";
  const allReady = input.participants.every(prop("ready"));
  const build = (
    field: "held" | "released" | "example",
    text: string,
    y: number,
    fontSize: FitTextSize,
  ): WrappedTextSlot => {
    return _createCaptionSlot(
      theme,
      field,
      text,
      y,
      fontSize,
      horizontal,
      allReady,
      poses,
      metrics,
    );
  };
  const held = build("held", input.copy.held, 572, 16);
  const released = allReady
    ? build("released", input.copy.released, 572, 16)
    : undefined;
  const example = build("example", input.copy.example, 596, 12);
  const stateIds = released ? ["copy.held", "copy.released"] : ["copy.held"];
  const relations: StockTextNeighbors[] = [
    ...stateIds.map((slotId) => {
      return { slotId, below: ["copy.example"] };
    }),
    { slotId: "copy.example", above: stateIds },
  ];
  return [
    ...withStockTextClearance(
      released ? [held, released, example] : [held, example],
      relations,
    ),
  ];
}
