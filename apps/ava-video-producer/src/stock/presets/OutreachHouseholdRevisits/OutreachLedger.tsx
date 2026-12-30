import { prop } from "@avandar/utils";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { OutreachLedgerRows } from "./OutreachLedgerRows";
import type { Input } from "./OutreachHouseholdRevisits.schema";
import type { ReactNode } from "react";

type Props = { input: Input; completed: Input["visits"] };
const LEDGER_FIELDS = [
  "visits",
  "visited",
  "contacted",
  "noContact",
  "unvisited",
  "denominator",
] as const;

function _getCounts({
  input,
  completed,
}: Readonly<{ input: Readonly<Input>; completed: Readonly<Input["visits"]> }>) {
  const visited = new Set(completed.map(prop("householdId")));
  const contacted = new Set(
    completed.filter(prop("contacted")).map(prop("householdId")),
  );
  return {
    visits: completed.length,
    visited: visited.size,
    contacted: contacted.size,
    noContact: visited.size - contacted.size,
    unvisited: input.households.length - visited.size,
    denominator: input.households.length,
  };
}

/**
 * Event and household totals remain separate from the exclusive final states.
 */
export function OutreachLedger({
  input,
  completed,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const counts = _getCounts({ input, completed });
  const states = Array.from({ length: input.visits.length + 1 }, (_, count) => {
    return _getCounts({ input, completed: input.visits.slice(0, count) });
  });
  const fills = [
    tokens.color.text,
    tokens.color.text,
    tokens.color.positive,
    tokens.color.highlight,
    tokens.color.textMuted,
    tokens.color.text,
  ];
  const rows = LEDGER_FIELDS.map((key, index) => {
    return {
      key,
      label: input.copy[key],
      value: counts[key],
      envelopeTexts: [
        ...new Set(
          states.map((state) => {
            return String(state[key]);
          }),
        ),
      ],
      visible: index >= 2 || input.showUniqueLedger,
      color: fills[index],
    };
  });
  return <OutreachLedgerRows rows={rows} />;
}
