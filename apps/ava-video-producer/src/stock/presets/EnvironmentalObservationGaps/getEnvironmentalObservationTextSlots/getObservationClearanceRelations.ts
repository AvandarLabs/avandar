import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../EnvironmentalObservationGaps.schema";
import type { makeObservationLayoutFromInput } from "../makeObservationLayoutFromInput";

function _getHeaderAndLeftRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const hasChecks = input.fieldChecks.length > 0;
  const belowLeftColumn = hasChecks
    ? ["fieldChecks.0.number", "fieldChecks.0.label"]
    : input.showCoverageTotals
      ? ["copy.observed"]
      : undefined;
  const checkCaptionRelations: StockTextNeighbors[] = hasChecks
    ? [
        {
          slotId: "copy.fieldCheck",
          above: ["copy.disclaimer"],
          below: ["copy.pointSupport"],
        },
        {
          slotId: "copy.pointSupport",
          above: ["copy.fieldCheck"],
          below: belowLeftColumn,
        },
      ]
    : [];
  return [
    {
      slotId: "metric.label",
      right: ["metric.unit"],
      below: ["copy.map", "copy.disclaimer"],
    },
    {
      slotId: "metric.unit",
      left: ["metric.label"],
      right: ["metric.periodLabel"],
      below: ["copy.map"],
    },
    {
      slotId: "metric.periodLabel",
      left: ["metric.unit"],
      below: ["copy.map"],
    },
    {
      slotId: "copy.map",
      above: ["metric.label", "metric.unit", "metric.periodLabel"],
    },
    {
      slotId: "copy.disclaimer",
      above: ["metric.label"],
      below: hasChecks ? ["copy.fieldCheck"] : belowLeftColumn,
    },
    ...checkCaptionRelations,
  ];
}

function _getDecisionAndCheckFooterRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const checkIds = input.fieldChecks.map((_check, index) => {
    return {
      numberId: `fieldChecks.${index}.number`,
      labelId: `fieldChecks.${index}.label`,
      valueId: `fieldChecks.${index}.value`,
    };
  });
  const coverageRow = input.showCoverageTotals
    ? ["copy.observed", "copy.missing"]
    : [];
  const checkRelations = checkIds.flatMap((ids, index) => {
    const prev = checkIds[index - 1];
    const next = checkIds[index + 1];
    const aboveList = [
      ...(index === 0 ? ["copy.pointSupport"] : []),
      ...(index <= 1 ? ["decision.actorLabel"] : []),
      ...(index >= 1 ? ["decision.actionLabel"] : []),
    ];
    return [
      {
        slotId: ids.numberId,
        above: aboveList,
        left: prev ? [prev.labelId] : undefined,
        right: [ids.labelId],
        below: input.showCoverageTotals ? coverageRow : undefined,
      },
      {
        slotId: ids.labelId,
        above: aboveList,
        left: [ids.numberId],
        right: next ? [next.numberId] : undefined,
        below: [ids.valueId, ...coverageRow],
      },
      {
        slotId: ids.valueId,
        above: [ids.labelId],
        left: prev ? [prev.valueId] : undefined,
        right: next ? [next.valueId] : undefined,
        below: input.showCoverageTotals ? coverageRow : undefined,
      },
    ];
  });
  return [
    {
      slotId: "decision.actorLabel",
      right: ["decision.actionLabel"],
      below: [
        ...checkIds.slice(0, 2).flatMap((ids) => {
          return [ids.numberId, ids.labelId];
        }),
        ...coverageRow,
      ],
    },
    {
      slotId: "decision.actionLabel",
      left: ["decision.actorLabel"],
      below: [
        ...checkIds.slice(1).flatMap((ids) => {
          return [ids.numberId, ids.labelId];
        }),
        ...coverageRow,
      ],
    },
    ...checkRelations,
  ];
}

function _getCoverageRelations(input: Readonly<Input>): StockTextNeighbors[] {
  if (!input.showCoverageTotals) {
    return [];
  }
  const checkBottomIds = input.fieldChecks.flatMap((_check, index) => {
    return [
      `fieldChecks.${index}.number`,
      `fieldChecks.${index}.label`,
      `fieldChecks.${index}.value`,
    ];
  });
  const aboveObserved = [
    ...(input.fieldChecks.length === 0 ? ["copy.disclaimer"] : []),
    "decision.actorLabel",
    ...checkBottomIds,
  ];
  const aboveMissing = [
    "decision.actorLabel",
    "decision.actionLabel",
    ...checkBottomIds,
  ];
  return [
    {
      slotId: "copy.observed",
      above: aboveObserved,
      right: ["copy.missing"],
      below: ["coverage.observedValue", "coverage.observedUnit"],
    },
    {
      slotId: "copy.missing",
      above: aboveMissing,
      left: ["copy.observed"],
      below: ["coverage.missingValue", "coverage.missingUnit"],
    },
    {
      slotId: "coverage.observedValue",
      above: ["copy.observed"],
      right: ["coverage.observedUnit"],
    },
    {
      slotId: "coverage.observedUnit",
      above: ["copy.observed"],
      left: ["coverage.observedValue"],
      right: ["coverage.missingValue"],
    },
    {
      slotId: "coverage.missingValue",
      above: ["copy.missing"],
      left: ["coverage.observedUnit"],
      right: ["coverage.missingUnit"],
    },
    {
      slotId: "coverage.missingUnit",
      above: ["copy.missing"],
      left: ["coverage.missingValue"],
    },
  ];
}

function _getCellInternalRelations(
  input: Readonly<Input>,
  layout: ReturnType<typeof makeObservationLayoutFromInput>,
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
        left: badgeIndex > 0 ? [cellBadges[badgeIndex - 1]] : undefined,
        right:
          badgeIndex + 1 < cellBadges.length
            ? [cellBadges[badgeIndex + 1]]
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
 * Declares symmetric directional clearance relations across context captions,
 * decision labels, field check summaries, coverage totals, and cell labels.
 */
export function getObservationClearanceRelations(
  input: Readonly<Input>,
  layout: ReturnType<typeof makeObservationLayoutFromInput>,
): StockTextNeighbors[] {
  return [
    ..._getHeaderAndLeftRelations(input),
    ..._getDecisionAndCheckFooterRelations(input),
    ..._getCoverageRelations(input),
    ..._getCellInternalRelations(input, layout),
  ];
}
