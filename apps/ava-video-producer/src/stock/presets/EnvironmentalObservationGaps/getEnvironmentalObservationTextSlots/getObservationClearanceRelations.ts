import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../EnvironmentalObservationGaps.schema";
import type { makeObservationLayoutFromInput } from "../makeObservationLayoutFromInput";

type OuterSlotLayout = Readonly<{
  slotId: string;
  xMin: number;
  xMax: number;
  y: number;
  rowBand: number;
}>;

function _doHorizontalSpansOverlap(
  first: OuterSlotLayout,
  second: OuterSlotLayout,
): boolean {
  return first.xMin < second.xMax && second.xMin < first.xMax;
}

function _getHeaderAndDecisionLayouts(
  input: Readonly<Input>,
): OuterSlotLayout[] {
  const checkCaptions: OuterSlotLayout[] =
    input.fieldChecks.length > 0
      ? [
          {
            slotId: "copy.fieldCheck",
            xMin: 32,
            xMax: 222,
            y: 347,
            rowBand: 347,
          },
          {
            slotId: "copy.pointSupport",
            xMin: 32,
            xMax: 222,
            y: 409,
            rowBand: 426,
          },
        ]
      : [];
  return [
    { slotId: "metric.label", xMin: 32, xMax: 332, y: 27, rowBand: 27 },
    { slotId: "metric.unit", xMin: 350, xMax: 500, y: 27, rowBand: 27 },
    { slotId: "metric.periodLabel", xMin: 520, xMax: 928, y: 27, rowBand: 27 },
    { slotId: "copy.map", xMin: 270, xMax: 920, y: 83, rowBand: 83 },
    { slotId: "copy.disclaimer", xMin: 32, xMax: 222, y: 252, rowBand: 252 },
    ...checkCaptions,
    {
      slotId: "decision.actorLabel",
      xMin: 270,
      xMax: 580,
      y: 426,
      rowBand: 426,
    },
    {
      slotId: "decision.actionLabel",
      xMin: 600,
      xMax: 928,
      y: 426,
      rowBand: 426,
    },
  ];
}

function _getFieldCheckFooterLayouts(
  input: Readonly<Input>,
): OuterSlotLayout[] {
  return input.fieldChecks.flatMap((_check, index) => {
    const xBase = 32 + index * 310;
    return [
      {
        slotId: `fieldChecks.${index}.number`,
        xMin: xBase,
        xMax: xBase + 20,
        y: 479,
        rowBand: 479,
      },
      {
        slotId: `fieldChecks.${index}.label`,
        xMin: xBase + 20,
        xMax: xBase + 290,
        y: 479,
        rowBand: 479,
      },
      {
        slotId: `fieldChecks.${index}.value`,
        xMin: xBase + 20,
        xMax: xBase + 290,
        y: 530,
        rowBand: 530,
      },
    ];
  });
}

function _getCoverageFooterLayouts(input: Readonly<Input>): OuterSlotLayout[] {
  if (!input.showCoverageTotals) {
    return [];
  }
  return [
    { slotId: "copy.observed", xMin: 32, xMax: 460, y: 546, rowBand: 546 },
    { slotId: "copy.missing", xMin: 498, xMax: 926, y: 546, rowBand: 546 },
    {
      slotId: "coverage.observedValue",
      xMin: 32,
      xMax: 322,
      y: 594,
      rowBand: 594,
    },
    {
      slotId: "coverage.observedUnit",
      xMin: 340,
      xMax: 460,
      y: 594,
      rowBand: 594,
    },
    {
      slotId: "coverage.missingValue",
      xMin: 498,
      xMax: 788,
      y: 594,
      rowBand: 594,
    },
    {
      slotId: "coverage.missingUnit",
      xMin: 806,
      xMax: 926,
      y: 594,
      rowBand: 594,
    },
  ];
}

function _getFooterLayouts(input: Readonly<Input>): OuterSlotLayout[] {
  return [
    ..._getFieldCheckFooterLayouts(input),
    ..._getCoverageFooterLayouts(input),
  ];
}

function _createOuterNeighborsForSlot(
  slot: OuterSlotLayout,
  allSlots: readonly OuterSlotLayout[],
): StockTextNeighbors {
  const above = allSlots
    .filter((other) => {
      return other.y < slot.y && _doHorizontalSpansOverlap(slot, other);
    })
    .map((other) => {
      return other.slotId;
    });
  const below = allSlots
    .filter((other) => {
      return other.y > slot.y && _doHorizontalSpansOverlap(slot, other);
    })
    .map((other) => {
      return other.slotId;
    });
  const left = allSlots
    .filter((other) => {
      return other.rowBand === slot.rowBand && other.xMax <= slot.xMin;
    })
    .map((other) => {
      return other.slotId;
    });
  const right = allSlots
    .filter((other) => {
      return other.rowBand === slot.rowBand && other.xMin >= slot.xMax;
    })
    .map((other) => {
      return other.slotId;
    });
  return {
    slotId: slot.slotId,
    ...(above.length > 0 ? { above } : {}),
    ...(below.length > 0 ? { below } : {}),
    ...(left.length > 0 ? { left } : {}),
    ...(right.length > 0 ? { right } : {}),
  };
}

type ObservationLayout = Readonly<
  ReturnType<typeof makeObservationLayoutFromInput>
>;

function _getCellInternalRelations(
  input: Readonly<Input>,
  layout: ObservationLayout,
): StockTextNeighbors[] {
  return input.cells.flatMap((cell, index) => {
    const labelId = `cells.${index}.label`;
    const valueId = `cells.${index}.value`;
    const cellBadges = layout.checks
      .filter((check) => {
        return check.cellId === cell.id;
      })
      .sort((first, second) => {
        return first.x - second.x;
      })
      .map((check) => {
        return `fieldChecks.${check.key - 1}.badge`;
      });
    const badgeRelations = cellBadges.map((slotId, badgeIndex) => {
      return {
        slotId,
        above: [valueId, labelId],
        left: badgeIndex > 0 ? cellBadges.slice(0, badgeIndex) : undefined,
        right:
          badgeIndex + 1 < cellBadges.length
            ? cellBadges.slice(badgeIndex + 1)
            : undefined,
      };
    });
    return [
      { slotId: labelId, below: [valueId, ...cellBadges] },
      { slotId: valueId, above: [labelId], below: cellBadges },
      ...badgeRelations,
    ];
  });
}

/**
 * Declares symmetric transitive directional clearance relations across context
 * captions, decision labels, field check summaries, coverage totals, and cells.
 */
export function getObservationClearanceRelations(
  input: Readonly<Input>,
  layout: ObservationLayout,
): StockTextNeighbors[] {
  const outerLayouts = [
    ..._getHeaderAndDecisionLayouts(input),
    ..._getFooterLayouts(input),
  ];
  return [
    ...outerLayouts.map((slot) => {
      return _createOuterNeighborsForSlot(slot, outerLayouts);
    }),
    ..._getCellInternalRelations(input, layout),
  ];
}
