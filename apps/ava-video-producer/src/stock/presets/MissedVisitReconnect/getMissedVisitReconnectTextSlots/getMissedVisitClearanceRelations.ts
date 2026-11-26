import { MISSED_VISIT_OUTCOMES } from "../MissedVisitReconnectTextGeometry";
import type { StockTextNeighbors } from "../../../primitives/stockTextSlots";
import type { Input } from "../MissedVisitReconnect.schema";

function _getCaseRelations(input: Readonly<Input>): StockTextNeighbors[] {
  const lastIndex = input.cases.length - 1;
  return input.cases.map((_item, index) => {
    return {
      slotId: `cases.${index}.label`,
      above: [index === 0 ? "places.homeLabel" : `cases.${index - 1}.label`],
      below:
        index < lastIndex
          ? [`cases.${index + 1}.label`]
          : input.showOutcomeLedger
            ? ["outcomes.unreached.count", "copy.unreached"]
            : ["copy.group"],
    };
  });
}

function _getOutcomeRelations(input: Readonly<Input>): StockTextNeighbors[] {
  if (!input.showOutcomeLedger) {
    return [];
  }
  const lastCase = `cases.${input.cases.length - 1}.label`;
  return MISSED_VISIT_OUTCOMES.flatMap((outcome, index) => {
    const prevOutcome =
      index > 0 ? MISSED_VISIT_OUTCOMES[index - 1] : undefined;
    const nextOutcome =
      index + 1 < MISSED_VISIT_OUTCOMES.length
        ? MISSED_VISIT_OUTCOMES[index + 1]
        : undefined;
    const belowCopy =
      index < 2
        ? ["copy.group", "ledger.groupTotal"]
        : input.showAttemptCount
          ? ["copy.attempts", "ledger.attemptTotal"]
          : [];
    return [
      {
        slotId: `outcomes.${outcome}.count`,
        above: index === 0 ? [lastCase] : [],
        below: [`copy.${outcome}`],
        left: prevOutcome ? [`outcomes.${prevOutcome}.count`] : [],
        right: nextOutcome ? [`outcomes.${nextOutcome}.count`] : [],
      },
      {
        slotId: `copy.${outcome}`,
        above:
          index === 0
            ? [lastCase, `outcomes.${outcome}.count`]
            : [`outcomes.${outcome}.count`],
        below: belowCopy,
        left: prevOutcome ? [`copy.${prevOutcome}`] : [],
        right: nextOutcome ? [`copy.${nextOutcome}`] : [],
      },
    ];
  });
}

function _getBottomRelations(input: Readonly<Input>): StockTextNeighbors[] {
  const lastCase = `cases.${input.cases.length - 1}.label`;
  const leftAbove = input.showOutcomeLedger
    ? ["copy.unreached", "copy.contacted"]
    : [lastCase];
  const rightAbove = input.showOutcomeLedger
    ? ["copy.booked", "copy.attended"]
    : [];
  const base: StockTextNeighbors[] = [
    {
      slotId: "copy.group",
      above: leftAbove,
      right: ["ledger.groupTotal"],
    },
    {
      slotId: "ledger.groupTotal",
      above: input.showOutcomeLedger
        ? ["copy.unreached", "copy.contacted"]
        : [],
      left: ["copy.group"],
      right: input.showAttemptCount ? ["copy.attempts"] : [],
    },
  ];
  if (!input.showAttemptCount) {
    return base;
  }
  return [
    ...base,
    {
      slotId: "copy.attempts",
      above: rightAbove,
      left: ["ledger.groupTotal"],
      right: ["ledger.attemptTotal"],
    },
    {
      slotId: "ledger.attemptTotal",
      above: rightAbove,
      left: ["copy.attempts"],
    },
  ];
}

/**
 * Returns symmetric directional text-to-text clearance relations for
 * `getMissedVisitReconnectTextSlots`.
 */
export function getMissedVisitClearanceRelations(
  input: Readonly<Input>,
): StockTextNeighbors[] {
  return [
    {
      slotId: "sceneLabel",
      below: ["places.homeLabel", "places.calendarLabel", "places.clinicLabel"],
    },
    {
      slotId: "places.homeLabel",
      above: ["sceneLabel"],
      below: ["cases.0.label"],
      right: ["places.calendarLabel"],
    },
    {
      slotId: "places.calendarLabel",
      above: ["sceneLabel"],
      left: ["places.homeLabel"],
      right: ["places.clinicLabel"],
    },
    {
      slotId: "places.clinicLabel",
      above: ["sceneLabel"],
      left: ["places.calendarLabel"],
    },
    ..._getCaseRelations(input),
    ..._getOutcomeRelations(input),
    ..._getBottomRelations(input),
  ];
}
