import { BatteryCheckedLabel } from "../BatteryCheckedLabel";
import { BatteryEquationTermLabel } from "../BatteryEquationTermLabel/BatteryEquationTermLabel";
import { BatteryEquationOperator } from "./BatteryEquationOperator";
import type { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  termKeys: readonly string[];
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
};

/** Renders the string label with authored geometry. */
export function BatteryEquationTerms({
  termKeys,
  tokens,
}: Readonly<Props>): ReactNode {
  return (
    <>
      {termKeys.map((termKey) => {
        return (
          <g key={termKey}>
            <BatteryEquationTermLabel termKey={termKey} />
            <BatteryCheckedLabel slotId={`equation.${termKey}.value`} />
            <BatteryEquationOperator
              slotId={`equation.${termKey}.operator`}
              fill={tokens.color.textMuted}
            />
          </g>
        );
      })}
    </>
  );
}
