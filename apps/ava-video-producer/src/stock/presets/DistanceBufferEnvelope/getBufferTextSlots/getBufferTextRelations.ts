import { getBufferIncludedLocations } from "../getBufferIncludedLocations";
import { getBufferSourceFieldIds } from "./getBufferSourceFieldIds";
import type { GeospatialTextNeighbors } from "../../geospatial/geospatialTextSlots";
import type { Input } from "../DistanceBufferEnvelope.schema";

/** Declares directional neighbors for all source and result slots. */
export function getBufferTextRelations(
  input: Input,
): GeospatialTextNeighbors[] {
  return [
    ..._headingRelations(),
    ..._railRelations(input),
    ..._resultRelations(input),
    ...input.locations.flatMap((_, index) => {
      return _sourceRelations(input, index);
    }),
  ];
}

function _headingRelations(): GeospatialTextNeighbors[] {
  return [
    { slotId: "copy.context", below: ["labels.qualifier"] },
    {
      slotId: "labels.qualifier",
      above: ["copy.context"],
      below: ["origin.label", "copy.source", "copy.result"],
    },
    {
      slotId: "origin.label",
      above: ["labels.qualifier"],
      below: ["radiusUnits"],
      right: ["copy.source"],
    },
    {
      slotId: "radiusUnits",
      above: ["origin.label"],
      right: ["locations.ratio"],
    },
    {
      slotId: "locations.ratio",
      above: ["labels.qualifier"],
      left: ["radiusUnits", "origin.label"],
    },
  ];
}

function _railRelations(input: Input): GeospatialTextNeighbors[] {
  return [
    {
      slotId: "copy.source",
      above: ["labels.qualifier"],
      below: ["labels.unit"],
      right: ["copy.result"],
    },
    {
      slotId: "copy.result",
      above: ["labels.qualifier"],
      below: ["labels.inside"],
      left: ["copy.source"],
    },
    {
      slotId: "labels.unit",
      above: ["copy.source"],
      below: ["locations.0.label"],
      right: ["labels.inside"],
    },
    {
      slotId: "labels.inside",
      above: ["copy.result"],
      below: getBufferIncludedLocations(input)
        .slice(0, 1)
        .map(({ index }) => {
          return `locations.${index}.result`;
        }),
      left: ["labels.unit"],
    },
  ];
}

function _sourceRelations(
  input: Input,
  index: number,
): GeospatialTextNeighbors[] {
  const above = index
    ? getBufferSourceFieldIds(input, index - 1)
    : ["labels.unit"];
  const below =
    index < input.locations.length - 1
      ? getBufferSourceFieldIds(input, index + 1)
      : ["labels.outside"];
  return [
    {
      slotId: `locations.${index}.number`,
      above,
      below,
      right: [
        `locations.${index}.label`,
        ...(input.showDistances ? [`locations.${index}.distance`] : []),
      ],
    },
    {
      slotId: `locations.${index}.label`,
      above,
      below,
      left: [`locations.${index}.number`],
      right: input.showDistances ? [`locations.${index}.distance`] : [],
    },
    ...(input.showDistances
      ? [
          {
            slotId: `locations.${index}.distance`,
            above,
            below,
            left: [`locations.${index}.number`, `locations.${index}.label`],
          },
        ]
      : []),
  ];
}

function _resultRelations(input: Input): GeospatialTextNeighbors[] {
  const included = getBufferIncludedLocations(input);
  return included.map(({ index }, position) => {
    return {
      slotId: `locations.${index}.result`,
      above: position
        ? [`locations.${included[position - 1].index}.result`]
        : ["labels.inside"],
      below:
        position < included.length - 1
          ? [`locations.${included[position + 1].index}.result`]
          : ["labels.outside"],
    };
  });
}
