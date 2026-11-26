import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../ReferralReturnAcknowledgement.schema";

const LEDGER_STATES = [
  "waiting",
  "attendedOpen",
  "closed",
  "referrals",
  "attendance",
  "returned",
] as const;

function _getLedgerRelations(showLedger: boolean): StockTextNeighbors[] {
  if (!showLedger) {
    return [];
  }
  return LEDGER_STATES.flatMap((state, index) => {
    const valueId = `ledger.${state}.value`;
    const labelId = `ledger.${state}.label`;
    const leftState = index > 0 ? LEDGER_STATES[index - 1] : undefined;
    const rightState =
      index + 1 < LEDGER_STATES.length ? LEDGER_STATES[index + 1] : undefined;
    return [
      {
        slotId: valueId,
        left: leftState ? [`ledger.${leftState}.value`] : [],
        right: rightState ? [`ledger.${rightState}.value`] : [],
        below: [labelId],
      },
      {
        slotId: labelId,
        above: [valueId],
        left: leftState ? [`ledger.${leftState}.label`] : [],
        right: rightState ? [`ledger.${rightState}.label`] : [],
      },
    ];
  });
}

function _getLaneRelations(input: Readonly<Input>): StockTextNeighbors[] {
  return input.referrals.flatMap((_referral, index) => {
    const personId = `referrals.${index}.personLabel`;
    const abovePerson =
      index === 0
        ? ["services.referring"]
        : [`referrals.${index - 1}.personLabel`];
    const belowPerson =
      index + 1 < input.referrals.length
        ? [`referrals.${index + 1}.personLabel`]
        : [];
    if (input.showLedger) {
      return [{ slotId: personId, above: abovePerson, below: belowPerson }];
    }
    const captionId = `referrals.${index}.stateCaption`;
    const aboveCaption =
      index > 0 ? [`referrals.${index - 1}.stateCaption`] : [];
    const belowCaption =
      index + 1 < input.referrals.length
        ? [`referrals.${index + 1}.stateCaption`]
        : [];
    return [
      { slotId: personId, above: abovePerson, below: belowPerson },
      { slotId: captionId, above: aboveCaption, below: belowCaption },
    ];
  });
}

/** Returns symmetric local clearance relations for referral return slots. */
export function getReturnClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  return [
    {
      slotId: "sceneLabel",
      below: ["services.referring", "services.receiving"],
    },
    {
      slotId: "services.referring",
      above: ["sceneLabel"],
      right: ["services.receiving"],
      below: ["referrals.0.personLabel"],
    },
    {
      slotId: "services.receiving",
      above: ["sceneLabel"],
      left: ["services.referring"],
    },
    ..._getLaneRelations(input),
    ..._getLedgerRelations(input.showLedger),
  ];
}
