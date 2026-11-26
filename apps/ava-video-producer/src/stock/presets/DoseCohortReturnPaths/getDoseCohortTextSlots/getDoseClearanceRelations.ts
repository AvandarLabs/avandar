import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../DoseCohortReturnPaths.schema";

const LEGEND_IDS = [
  "copy.recorded",
  "copy.missed",
  "copy.notDue",
  "copy.unknown",
] as const;

function _getHeaderRelations(input: Readonly<Input>): StockTextNeighbors[] {
  const visitLabelIds = input.visits.map((_visit, index) => {
    return `visits.${index}.label`;
  });
  const visitFractionIds = input.showFractions
    ? input.visits.map((_visit, index) => {
        return `visits.${index}.fraction`;
      })
    : [];
  const visitRelations = input.visits.flatMap((_visit, index) => {
    const labelId = `visits.${index}.label`;
    const fractionId = `visits.${index}.fraction`;
    const labelRelation: StockTextNeighbors = {
      slotId: labelId,
      above: ["sceneLabel", "copy.baseline", "baselineCount"],
      left: index > 0 ? [`visits.${index - 1}.label`] : undefined,
      right:
        index + 1 < input.visits.length
          ? [`visits.${index + 1}.label`]
          : undefined,
      below: input.showFractions ? [fractionId] : undefined,
    };
    return input.showFractions
      ? [
          labelRelation,
          {
            slotId: fractionId,
            above: [labelId],
            left: index > 0 ? [`visits.${index - 1}.fraction`] : undefined,
            right:
              index + 1 < input.visits.length
                ? [`visits.${index + 1}.fraction`]
                : undefined,
          },
        ]
      : [labelRelation];
  });
  return [
    {
      slotId: "sceneLabel",
      below: ["copy.baseline", "baselineCount", ...visitLabelIds],
    },
    {
      slotId: "copy.baseline",
      above: ["sceneLabel"],
      right: ["baselineCount"],
      below: ["participants.0.label", ...visitLabelIds, ...visitFractionIds],
    },
    {
      slotId: "baselineCount",
      above: ["sceneLabel"],
      left: ["copy.baseline"],
      below: [...visitLabelIds, ...visitFractionIds],
    },
    ...visitRelations,
  ];
}

function _getLaneAndLegendRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const lastParticipantIndex = input.participants.length - 1;
  const participantRelations = input.participants.map((_person, index) => {
    return {
      slotId: `participants.${index}.label`,
      above:
        index === 0 ? ["copy.baseline"] : [`participants.${index - 1}.label`],
      below:
        index === lastParticipantIndex
          ? ["copy.recorded", "copy.missed"]
          : [`participants.${index + 1}.label`],
    };
  });
  const legendRelations = LEGEND_IDS.map((slotId, index) => {
    return {
      slotId,
      above:
        index <= 1 ? [`participants.${lastParticipantIndex}.label`] : undefined,
      left: index > 0 ? [LEGEND_IDS[index - 1]] : undefined,
      right:
        index + 1 < LEGEND_IDS.length ? [LEGEND_IDS[index + 1]] : undefined,
      below: input.showFractions ? ["copy.retained"] : undefined,
    };
  });
  const retainedRelation: StockTextNeighbors[] = input.showFractions
    ? [{ slotId: "copy.retained", above: [...LEGEND_IDS] }]
    : [];
  return [...participantRelations, ...legendRelations, ...retainedRelation];
}

/**
 * Declares symmetric directional clearance relations across all headers,
 * participant lanes, legend captions, and optional fractions.
 */
export function getDoseClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  return [..._getHeaderRelations(input), ..._getLaneAndLegendRelations(input)];
}
