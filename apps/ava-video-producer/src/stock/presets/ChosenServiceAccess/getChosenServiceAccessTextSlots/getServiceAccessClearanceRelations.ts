import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../ChosenServiceAccess.schema";

/**
 * Returns symmetric text-to-text clearance relations across choice, entrance,
 * participant, staff, and caption labels for `chosen-service-access`.
 */
export function getServiceAccessClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  const serviceIds = input.services.map((_service, index) => {
    return `services.${index}.label`;
  });
  const choiceRelations: StockTextNeighbors[] = input.showChoiceLabel
    ? [{ slotId: "labels.choice", below: serviceIds }]
    : [];
  const serviceRelations: StockTextNeighbors[] = serviceIds.map(
    (slotId, index) => {
      const left = serviceIds.slice(0, index);
      const right = serviceIds.slice(index + 1);
      return {
        slotId,
        ...(input.showChoiceLabel ? { above: ["labels.choice"] } : {}),
        ...(left.length ? { left } : {}),
        ...(right.length ? { right } : {}),
      };
    },
  );
  return [
    ...choiceRelations,
    ...serviceRelations,
    {
      slotId: "labels.participant",
      right: ["labels.staff"],
      below: ["scenarioCaption"],
    },
    {
      slotId: "labels.staff",
      left: ["labels.participant"],
      below: ["scenarioCaption"],
    },
    {
      slotId: "scenarioCaption",
      above: ["labels.participant", "labels.staff"],
    },
  ];
}
