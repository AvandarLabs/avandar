import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../ReferralConsentWithdrawal.schema";

function _getPermissionRelations(input: Readonly<Input>): StockTextNeighbors[] {
  return input.permissions.flatMap((_permission, index) => {
    const recipient = `permissions.${index}.recipient`;
    const purpose = `permissions.${index}.purpose`;
    const status = `permissions.${index}.status`;
    if (input.showPurpose) {
      return [
        { slotId: recipient, below: [purpose, status] },
        { slotId: purpose, above: [recipient], below: [status] },
        { slotId: status, above: [recipient, purpose] },
      ];
    }
    return [
      { slotId: recipient, below: [status] },
      { slotId: status, above: [recipient] },
    ];
  });
}

function _getContactRelations(input: Readonly<Input>): StockTextNeighbors[] {
  return input.plannedContacts.flatMap((_contact, index) => {
    const label = `plannedContacts.${index}.label`;
    const status = `plannedContacts.${index}.status`;
    return [
      { slotId: label, below: [status] },
      { slotId: status, above: [label] },
    ];
  });
}

function _getHistoryRelations(input: Readonly<Input>): StockTextNeighbors[] {
  if (input.priorRecords.length === 0) {
    return [];
  }
  const heading: StockTextNeighbors = {
    slotId: "labels.history",
    below: ["priorRecords.0.recipient", "priorRecords.0.dateLabel"],
  };
  const records = input.priorRecords.flatMap((_record, index) => {
    const recipient = `priorRecords.${index}.recipient`;
    const dateLabel = `priorRecords.${index}.dateLabel`;
    const summary = `priorRecords.${index}.summary`;
    const above =
      index === 0 ? ["labels.history"] : [`priorRecords.${index - 1}.summary`];
    const below =
      index + 1 < input.priorRecords.length
        ? [
            `priorRecords.${index + 1}.recipient`,
            `priorRecords.${index + 1}.dateLabel`,
          ]
        : [];
    return [
      { slotId: recipient, above, right: [dateLabel], below: [summary] },
      { slotId: dateLabel, above, left: [recipient], below: [summary] },
      { slotId: summary, above: [recipient, dateLabel], below },
    ];
  });
  return [heading, ...records];
}

/** Returns symmetric local clearance relations for consent slots. */
export function getConsentClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  return [
    {
      slotId: "labels.example",
      below: ["people.participant", "people.worker"],
    },
    {
      slotId: "people.participant",
      above: ["labels.example"],
      right: ["people.worker"],
    },
    {
      slotId: "people.worker",
      above: ["labels.example"],
      left: ["people.participant"],
    },
    ..._getPermissionRelations(input),
    ..._getContactRelations(input),
    ..._getHistoryRelations(input),
  ];
}
