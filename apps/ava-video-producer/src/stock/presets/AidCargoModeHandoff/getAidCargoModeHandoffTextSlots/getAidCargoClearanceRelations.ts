import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../AidCargoModeHandoff.schema";

function _doSpansOverlap(
  firstMin: number,
  firstMax: number,
  secondMin: number,
  secondMax: number,
): boolean {
  return firstMin < secondMax && secondMin < firstMax;
}

function _getLegendIdsInSpan(
  input: Readonly<Input>,
  left: number,
  right: number,
): string[] {
  if (!input.showParcelLabels) {
    return [];
  }
  return input.parcels.flatMap((_parcel, parcelIndex) => {
    const ordinalX = 40 + parcelIndex * 230;
    const labelX = 65 + parcelIndex * 230;
    return [
      ...(_doSpansOverlap(left, right, ordinalX, labelX)
        ? [`parcels.${parcelIndex}.legendOrdinal`]
        : []),
      ...(_doSpansOverlap(left, right, labelX, labelX + 195)
        ? [`parcels.${parcelIndex}.label`]
        : []),
    ];
  });
}

function _getCarriersAboveSpan(
  input: Readonly<Input>,
  left: number,
  right: number,
): string[] {
  return input.carriers.flatMap((_carrier, index) => {
    const carrierX = 60 + (index * 620) / (input.carriers.length - 1);
    return _doSpansOverlap(carrierX, carrierX + 250, left, right)
      ? [`carriers.${index}.handoffLabel`]
      : [];
  });
}

function _getLegendRelations(input: Readonly<Input>): StockTextNeighbors[] {
  if (!input.showParcelLabels) {
    return [];
  }
  const legendIds = input.parcels.flatMap((_parcel, index) => {
    return [`parcels.${index}.legendOrdinal`, `parcels.${index}.label`];
  });
  return legendIds.map((slotId, order) => {
    const parcelIndex = Math.floor(order / 2);
    const isOrdinal = order % 2 === 0;
    const left = (isOrdinal ? 40 : 65) + parcelIndex * 230;
    const right = isOrdinal ? 65 + parcelIndex * 230 : left + 195;
    return {
      slotId,
      above: [
        "scenarioCaption",
        ...(_doSpansOverlap(left, right, 625, 905) ? ["receivingLabel"] : []),
        ..._getCarriersAboveSpan(input, left, right),
      ],
      left: legendIds.slice(0, order),
      right: legendIds.slice(order + 1),
    };
  });
}

/**
 * Returns symmetric transitive horizontal and vertical clearance relations for
 * caption, receiving, carrier handoff, and parcel legend slots.
 */
export function getAidCargoClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const carrierIds = input.carriers.map((_carrier, index) => {
    return `carriers.${index}.handoffLabel`;
  });
  const allLegendIds = input.showParcelLabels
    ? input.parcels.flatMap((_parcel, index) => {
        return [`parcels.${index}.legendOrdinal`, `parcels.${index}.label`];
      })
    : [];
  const carrierRelations: StockTextNeighbors[] = carrierIds.map(
    (slotId, index) => {
      const carrierX = 60 + (index * 620) / (input.carriers.length - 1);
      return {
        slotId,
        above: [
          "scenarioCaption",
          ...(_doSpansOverlap(carrierX, carrierX + 250, 625, 905)
            ? ["receivingLabel"]
            : []),
        ],
        below: _getLegendIdsInSpan(input, carrierX, carrierX + 250),
        left: carrierIds.slice(0, index),
        right: carrierIds.slice(index + 1),
      };
    },
  );
  return [
    {
      slotId: "scenarioCaption",
      below: ["receivingLabel", ...carrierIds, ...allLegendIds],
    },
    {
      slotId: "receivingLabel",
      above: ["scenarioCaption"],
      below: [
        ..._getCarriersAboveSpan(input, 625, 905),
        ..._getLegendIdsInSpan(input, 625, 905),
      ],
    },
    ...carrierRelations,
    ..._getLegendRelations(input),
  ];
}
