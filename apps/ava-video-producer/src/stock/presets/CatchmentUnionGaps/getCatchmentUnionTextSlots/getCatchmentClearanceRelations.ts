import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../CatchmentUnionGaps.schema";

function _getIndices(count: number): number[] {
  return Array.from({ length: count }, (_unused, index) => {
    return index;
  });
}

function _getRightCatchmentIds(input: Readonly<Input>): string[] {
  return _getIndices(input.catchments.length)
    .filter((index) => {
      return index >= 2;
    })
    .map((index) => {
      return `catchments.${index}.label`;
    });
}

function _getCatchmentLabelRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const indices = _getIndices(input.catchments.length);
  const householdLabels = _getIndices(input.households.length).map((index) => {
    return `households.${index}.label`;
  });
  const measureSlotId = `copy.${input.measure}`;
  return indices.map((index) => {
    const left = indices
      .filter((other) => {
        return other < index;
      })
      .map((other) => {
        return `catchments.${other}.label`;
      });
    const right = indices
      .filter((other) => {
        return other > index;
      })
      .map((other) => {
        return `catchments.${other}.label`;
      });
    return {
      slotId: `catchments.${index}.label`,
      above: ["copy.context"],
      left: left.length > 0 ? left : undefined,
      right: right.length > 0 ? right : undefined,
      below:
        index >= 2
          ? [
              ...householdLabels,
              measureSlotId,
              "copy.total",
              "summary.denominatorCount",
              "copy.overlap",
            ]
          : [measureSlotId],
    };
  });
}

function _getHouseholdLabelRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const measureSlotId = `copy.${input.measure}`;
  const indices = _getIndices(input.households.length);
  const rightCatchments = _getRightCatchmentIds(input);
  return indices.map((index) => {
    const aboveHouseholds = indices
      .filter((other) => {
        return other < index;
      })
      .map((other) => {
        return `households.${other}.label`;
      });
    const belowHouseholds = indices
      .filter((other) => {
        return other > index;
      })
      .map((other) => {
        return `households.${other}.label`;
      });
    return {
      slotId: `households.${index}.label`,
      above: ["copy.context", ...rightCatchments, ...aboveHouseholds],
      below: [
        ...belowHouseholds,
        measureSlotId,
        "copy.total",
        "summary.denominatorCount",
        "copy.overlap",
      ],
    };
  });
}

function _getSummaryCaptionRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const measureSlotId = `copy.${input.measure}`;
  const householdLabels = _getIndices(input.households.length).map((index) => {
    return `households.${index}.label`;
  });
  const rightCatchments = _getRightCatchmentIds(input);
  return [
    {
      slotId: "copy.covered",
      above: [measureSlotId],
      right: ["copy.uncovered", "copy.total"],
      below: ["summary.coveredCount"],
    },
    {
      slotId: "copy.uncovered",
      above: [measureSlotId],
      left: ["copy.covered"],
      right: ["copy.total"],
      below: ["summary.uncoveredCount"],
    },
    {
      slotId: "copy.total",
      above: [measureSlotId, ...householdLabels, ...rightCatchments],
      left: ["copy.uncovered", "copy.covered"],
      below: ["summary.denominatorCount"],
    },
  ];
}

function _getSummaryCountRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const measureSlotId = `copy.${input.measure}`;
  const householdLabels = _getIndices(input.households.length).map((index) => {
    return `households.${index}.label`;
  });
  const rightCatchments = _getRightCatchmentIds(input);
  return [
    {
      slotId: "summary.coveredCount",
      above: ["copy.covered", measureSlotId],
      right: ["summary.uncoveredCount", "summary.denominatorCount"],
      below: ["copy.overlap"],
    },
    {
      slotId: "summary.uncoveredCount",
      above: ["copy.uncovered", measureSlotId],
      left: ["summary.coveredCount"],
      right: ["summary.denominatorCount"],
      below: ["copy.overlap"],
    },
    {
      slotId: "summary.denominatorCount",
      above: [
        "copy.total",
        measureSlotId,
        ...householdLabels,
        ...rightCatchments,
      ],
      left: ["summary.uncoveredCount", "summary.coveredCount"],
      below: ["copy.overlap"],
    },
    {
      slotId: "copy.overlap",
      above: [
        "summary.coveredCount",
        "summary.uncoveredCount",
        "summary.denominatorCount",
        ...householdLabels,
        ...rightCatchments,
      ],
    },
  ];
}

/** Declares symmetric text clearance relations for Catchment Union Gaps. */
export function getCatchmentClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const measureSlotId = `copy.${input.measure}`;
  const catchmentLabels = _getIndices(input.catchments.length).map((index) => {
    return `catchments.${index}.label`;
  });
  const householdLabels = _getIndices(input.households.length).map((index) => {
    return `households.${index}.label`;
  });
  return [
    {
      slotId: "copy.context",
      below: [...catchmentLabels, ...householdLabels, measureSlotId],
    },
    ..._getCatchmentLabelRelations(input),
    ..._getHouseholdLabelRelations(input),
    {
      slotId: measureSlotId,
      above: ["copy.context", ...catchmentLabels, ...householdLabels],
      below: [
        "copy.covered",
        "copy.uncovered",
        "copy.total",
        "summary.coveredCount",
        "summary.uncoveredCount",
        "summary.denominatorCount",
      ],
    },
    ..._getSummaryCaptionRelations(input),
    ..._getSummaryCountRelations(input),
  ];
}
