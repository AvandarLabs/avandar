import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../VaccinationSessionBalance.schema";

function _getHeadingRelations(input: Readonly<Input>): StockTextNeighbors[] {
  return [
    {
      slotId: "sceneLabel",
      below: ["copy.opening", "copy.administered", "copy.remaining"],
    },
    {
      slotId: "copy.opening",
      above: ["sceneLabel"],
      right: ["copy.administered"],
    },
    {
      slotId: "copy.administered",
      above: ["sceneLabel"],
      left: ["copy.opening"],
      right: ["copy.remaining"],
    },
    {
      slotId: "copy.remaining",
      above: ["sceneLabel"],
      left: ["copy.administered"],
      below: ["copy.discarded"],
    },
    {
      slotId: "copy.discarded",
      above: ["copy.remaining"],
      below: input.showPeopleTotal ? ["copy.people"] : undefined,
    },
  ];
}

function _getRecipientRelations(count: number): StockTextNeighbors[] {
  return Array.from({ length: count }, (_unused, index) => {
    const col = index % 2;
    return {
      slotId: `recipients.${index}.label`,
      above: index >= 2 ? [`recipients.${index - 2}.label`] : undefined,
      below: index + 2 < count ? [`recipients.${index + 2}.label`] : undefined,
      left: col === 1 ? [`recipients.${index - 1}.label`] : undefined,
      right:
        col === 0 && index + 1 < count
          ? [`recipients.${index + 1}.label`]
          : undefined,
    };
  });
}

function _getTotalRelations(input: Readonly<Input>): StockTextNeighbors[] {
  const equationRelations: StockTextNeighbors[] = input.showEquation
    ? [
        {
          slotId: "copy.unit",
          right: input.showPeopleTotal ? ["copy.people"] : undefined,
          below: ["totals.equation"],
        },
        {
          slotId: "totals.equation",
          above: ["copy.unit"],
          right: input.showPeopleTotal ? ["totals.people"] : undefined,
        },
      ]
    : [];
  const peopleRelations: StockTextNeighbors[] = input.showPeopleTotal
    ? [
        {
          slotId: "copy.people",
          above: ["copy.discarded"],
          left: input.showEquation ? ["copy.unit"] : undefined,
          below: ["totals.people"],
        },
        {
          slotId: "totals.people",
          above: ["copy.people"],
          left: input.showEquation ? ["totals.equation"] : undefined,
        },
      ]
    : [];
  return [...equationRelations, ...peopleRelations];
}

/**
 * Returns symmetric text-to-text clearance relations across headings,
 * recipient labels, and optional balancing totals.
 */
export function getSessionClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  return [
    ..._getHeadingRelations(input),
    ..._getRecipientRelations(input.recipients.length),
    ..._getTotalRelations(input),
  ];
}
