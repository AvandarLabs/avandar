import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../ChosenServiceAccess.schema";

const LOWER_IDS = [
  "labels.participant",
  "labels.staff",
  "scenarioCaption",
] as const;

function _createServiceRelations(
  serviceIds: readonly string[],
  showChoiceLabel: boolean,
): StockTextNeighbors[] {
  return serviceIds.map((slotId, index) => {
    const left = serviceIds.slice(0, index);
    const right = serviceIds.slice(index + 1);
    return {
      slotId,
      ...(showChoiceLabel ? { above: ["labels.choice"] } : {}),
      ...(left.length ? { left } : {}),
      ...(right.length ? { right } : {}),
      below: LOWER_IDS,
    };
  });
}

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
  const upperIds = [
    ...(input.showChoiceLabel ? ["labels.choice"] : []),
    ...serviceIds,
  ];
  const choiceRelations: StockTextNeighbors[] = input.showChoiceLabel
    ? [{ slotId: "labels.choice", below: [...serviceIds, ...LOWER_IDS] }]
    : [];
  return [
    ...choiceRelations,
    ..._createServiceRelations(serviceIds, input.showChoiceLabel),
    {
      slotId: "labels.participant",
      above: upperIds,
      right: ["labels.staff"],
      below: ["scenarioCaption"],
    },
    {
      slotId: "labels.staff",
      above: upperIds,
      left: ["labels.participant"],
      below: ["scenarioCaption"],
    },
    {
      slotId: "scenarioCaption",
      above: [...upperIds, "labels.participant", "labels.staff"],
    },
  ];
}
