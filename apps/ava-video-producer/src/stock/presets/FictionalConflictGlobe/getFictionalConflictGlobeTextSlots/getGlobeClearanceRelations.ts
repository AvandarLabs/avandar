import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../FictionalConflictGlobe.schema";

function _getIncidentRelations(input: Readonly<Input>): StockTextNeighbors[] {
  const lastIndex = input.incidents.length - 1;
  return input.incidents.flatMap((_incident, index) => {
    const indexId = `incidents.${index}.index`;
    const labelId = `incidents.${index}.label`;
    return [
      {
        slotId: indexId,
        above:
          index === 0 ? ["scenarioCaption"] : [`incidents.${index - 1}.index`],
        right: [labelId],
        below:
          index === lastIndex
            ? ["markerMeaning"]
            : [`incidents.${index + 1}.index`],
      },
      {
        slotId: labelId,
        above:
          index === 0 ? ["scenarioCaption"] : [`incidents.${index - 1}.label`],
        left: [indexId],
        below:
          index === lastIndex
            ? ["markerMeaning", "incidents.count"]
            : [`incidents.${index + 1}.label`],
      },
    ];
  });
}

/**
 * Declares symmetric directional clearance relations across the top caption,
 * bottom legend, count, and optional incident callout rows.
 */
export function getGlobeClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  if (!input.showLabels) {
    return [
      {
        slotId: "scenarioCaption",
        below: ["markerMeaning", "incidents.count"],
      },
      {
        slotId: "markerMeaning",
        above: ["scenarioCaption"],
        right: ["incidents.count"],
      },
      {
        slotId: "incidents.count",
        above: ["scenarioCaption"],
        left: ["markerMeaning"],
      },
    ];
  }
  const lastIndex = input.incidents.length - 1;
  return [
    {
      slotId: "scenarioCaption",
      below: [
        "incidents.0.index",
        "incidents.0.label",
        "markerMeaning",
        "incidents.count",
      ],
    },
    {
      slotId: "markerMeaning",
      above: [
        "scenarioCaption",
        `incidents.${lastIndex}.index`,
        `incidents.${lastIndex}.label`,
      ],
      right: ["incidents.count"],
    },
    {
      slotId: "incidents.count",
      above: ["scenarioCaption", `incidents.${lastIndex}.label`],
      left: ["markerMeaning"],
    },
    ..._getIncidentRelations(input),
  ];
}
