import { prop } from "@avandar/utils";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { OutreachLedgerRow } from "./OutreachLedgerRow";
import type { Input } from "./OutreachHouseholdRevisits.schema";
import type { OutreachLedgerKey } from "./OutreachHouseholdRevisitsTextGeometry";
import type { ReactNode } from "react";

type Props = { input: Input; completed: Input["visits"] };

type LedgerRow = {
  key: OutreachLedgerKey;
  label: string;
  value: number;
  visible: boolean;
  color: string;
};

type LedgerRowsOptions = Props & {
  visited: ReadonlySet<string>;
  contactedHouseholds: ReadonlySet<string>;
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
};

function _getLedgerRowsFromVisitCounts({
  input,
  completed,
  visited,
  contactedHouseholds,
  tokens,
}: Readonly<LedgerRowsOptions>): LedgerRow[] {
  const specs: Array<[OutreachLedgerKey, number, boolean, string]> = [
    ["visits", completed.length, input.showUniqueLedger, tokens.color.text],
    ["visited", visited.size, input.showUniqueLedger, tokens.color.text],
    ["contacted", contactedHouseholds.size, true, tokens.color.positive],
    [
      "noContact",
      visited.size - contactedHouseholds.size,
      true,
      tokens.color.highlight,
    ],
    [
      "unvisited",
      input.households.length - visited.size,
      true,
      tokens.color.textMuted,
    ],
    ["denominator", input.households.length, true, tokens.color.text],
  ];
  return specs.map(([key, value, visible, color]) => {
    return { key, label: input.copy[key], value, visible, color };
  });
}

/**
 * Event and household totals remain separate from the exclusive final states.
 */
export function OutreachLedger({
  input,
  completed,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const visited = new Set(completed.map(prop("householdId")));
  const contactedHouseholds = new Set(
    completed.filter(prop("contacted")).map(prop("householdId")),
  );
  const rows = _getLedgerRowsFromVisitCounts({
    input,
    completed,
    visited,
    contactedHouseholds,
    tokens,
  });
  return (
    <g>
      {rows.map((row, index) => {
        return row.visible ? (
          <OutreachLedgerRow
            key={row.key}
            ledgerKey={row.key}
            index={index}
            label={row.label}
            value={row.value}
            color={row.color}
          />
        ) : undefined;
      })}
    </g>
  );
}
