import { getIntersectedStockBounds } from "../../../primitives/getIntersectedStockBounds";
import { getRoundedRectInsetFromTextSlot } from "../../../primitives/getRoundedRectInsetFromTextSlot";
import {
  STOCK_TEXT_CANVAS,
  getStockLabelSlot,
} from "../../../primitives/stockTextSlots";
import {
  SCHEDULE_BUFFER_ITEM,
  createScheduleNeighbor,
  getScheduleReserveWitnesses,
  getScheduleSlotDiagnostic,
  type ScheduleFramePose,
  type ScheduleThemeMetrics,
} from "../ScheduleBufferTextGeometry";
import type { ResolvedVideoTheme } from "../../../../videoTheme/videoTheme.types";
import type {
  StockTextRectangle,
  WrappedTextSlot,
} from "../../../contracts/stockTextLayout/stockTextLayout.types";
import type { Input } from "../ScheduleBuffer.schema";

/** Shared theme, timeline, and metrics for Schedule Buffer slot builders. */
export type ScheduleBuildContext = {
  input: Input;
  theme: ResolvedVideoTheme;
  timeline: readonly ScheduleFramePose[];
  metrics: Readonly<ScheduleThemeMetrics>;
};

type ExternalCardSpec = {
  slotIndex: number;
  labelSlotId: string;
  labelFieldPath: ReadonlyArray<string | number>;
  labelText: string;
  valueSlotId: string;
  valueFieldPath: ReadonlyArray<string | number>;
  valueText: string;
  valueEnvelopeTexts?: readonly string[];
  unitSlotId: string;
};

function _getCardInnerRect(
  baseSlot: WrappedTextSlot,
  slotX: number,
  slotWidth: number,
  cellRadius: number,
): StockTextRectangle {
  const cardWidth = slotWidth - 8;
  const inset = getRoundedRectInsetFromTextSlot({
    slot: baseSlot,
    width: cardWidth,
    height: 155,
    radius: cellRadius,
    stroke: 0,
    top: 418,
  });
  return getIntersectedStockBounds(STOCK_TEXT_CANVAS, {
    x: slotX + 4 + inset,
    y: 418,
    width: Math.max(0.01, cardWidth - inset * 2),
    height: 155,
  });
}

function _buildCardLabelSlot(
  context: Readonly<ScheduleBuildContext>,
  spec: Readonly<ExternalCardSpec>,
  slotX: number,
  slotWidth: number,
): WrappedTextSlot {
  const { theme, metrics } = context;
  const baseSlot: WrappedTextSlot = {
    ...getStockLabelSlot(
      theme,
      SCHEDULE_BUFFER_ITEM,
      spec.labelFieldPath,
      spec.labelText,
      slotX + 12,
      440,
      slotWidth - 24,
      14,
      4,
    ),
    slotId: spec.labelSlotId,
  };
  return {
    ...baseSlot,
    availableBounds: _getCardInnerRect(
      baseSlot,
      slotX,
      slotWidth,
      metrics.cellRadius,
    ),
    ...getScheduleSlotDiagnostic({
      theme,
      shapeNeighbor: createScheduleNeighbor(
        `slot.${spec.slotIndex}.leader`,
        "sketch.shape",
      ),
      motionNeighbor: createScheduleNeighbor(
        "schedule.travel",
        "motion.travel.easing",
      ),
    }),
  };
}

function _createCardValueBaseSlots(
  context: Readonly<ScheduleBuildContext>,
  spec: Readonly<ExternalCardSpec>,
  slotX: number,
  slotWidth: number,
): [WrappedTextSlot, WrappedTextSlot] {
  const { input, theme } = context;
  return [
    {
      ...getStockLabelSlot(
        theme,
        SCHEDULE_BUFFER_ITEM,
        spec.valueFieldPath,
        spec.valueText,
        slotX + 12,
        518,
        slotWidth - 24,
        16,
        1,
      ),
      slotId: spec.valueSlotId,
      breakLongWords: false,
      envelopeTexts: spec.valueEnvelopeTexts,
    },
    {
      ...getStockLabelSlot(
        theme,
        SCHEDULE_BUFFER_ITEM,
        ["unitLabel"],
        input.unitLabel,
        slotX + 12,
        543,
        slotWidth - 24,
        12,
        2,
      ),
      slotId: spec.unitSlotId,
    },
  ];
}

function _buildCardValueSlots(
  context: Readonly<ScheduleBuildContext>,
  spec: Readonly<ExternalCardSpec>,
  slotX: number,
  slotWidth: number,
): WrappedTextSlot[] {
  const { theme, metrics } = context;
  const diagnostic = getScheduleSlotDiagnostic({
    theme,
    motionNeighbor: createScheduleNeighbor(
      "schedule.travel",
      "motion.travel.easing",
    ),
  });
  return _createCardValueBaseSlots(context, spec, slotX, slotWidth).map(
    (baseSlot) => {
      return {
        ...baseSlot,
        availableBounds: _getCardInnerRect(
          baseSlot,
          slotX,
          slotWidth,
          metrics.cellRadius,
        ),
        ...diagnostic,
      };
    },
  );
}

function _getExternalCardSpecs(input: Readonly<Input>): ExternalCardSpec[] {
  const taskSpecs: ExternalCardSpec[] = input.tasks.map((task, index) => {
    return {
      slotIndex: index,
      labelSlotId: `tasks.${index}.label`,
      labelFieldPath: ["tasks", index, "label"],
      labelText: task.label,
      valueSlotId: `tasks.${index}.duration`,
      valueFieldPath: ["tasks", index, "duration"],
      valueText: Number(task.duration.toFixed(1)).toString(),
      unitSlotId: `tasks.${index}.unitLabel`,
    };
  });
  return [
    ...taskSpecs,
    {
      slotIndex: input.tasks.length,
      labelSlotId: "scheduleLabels.reserve",
      labelFieldPath: ["scheduleLabels", "reserve"],
      labelText: input.scheduleLabels.reserve,
      valueSlotId: "reserve.remaining",
      valueFieldPath: ["reserveUnits"],
      valueText: Number(input.reserveUnits.toFixed(1)).toString(),
      valueEnvelopeTexts: getScheduleReserveWitnesses(input),
      unitSlotId: "reserve.unitLabel",
    },
    {
      slotIndex: input.tasks.length + 1,
      labelSlotId: "interruption.label",
      labelFieldPath: ["interruption", "label"],
      labelText: input.interruption.label,
      valueSlotId: "interruption.duration",
      valueFieldPath: ["interruption", "duration"],
      valueText: Number(input.interruption.duration.toFixed(1)).toString(),
      unitSlotId: "interruption.unitLabel",
    },
  ];
}

/** Declares all external card label, numeric readout, and unit text slots. */
export function getScheduleCardSlots(
  context: Readonly<ScheduleBuildContext>,
): WrappedTextSlot[] {
  const { input } = context;
  const slotWidth = 880 / (input.tasks.length + 2);
  return _getExternalCardSpecs(input).flatMap((spec) => {
    const slotX = 40 + spec.slotIndex * slotWidth;
    const labelSlot = _buildCardLabelSlot(context, spec, slotX, slotWidth);
    return input.showValues
      ? [labelSlot, ..._buildCardValueSlots(context, spec, slotX, slotWidth)]
      : [labelSlot];
  });
}
