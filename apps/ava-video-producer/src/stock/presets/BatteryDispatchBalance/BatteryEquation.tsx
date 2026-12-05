import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { BatteryEquationTerms } from "./BatteryEquationTerms/BatteryEquationTerms";
import type { Input } from "./BatteryDispatchBalance.schema";
import type { ReactNode } from "react";

/** Inputs for BatteryEquation. */
type Props = { input: Input };
/**
 * The complete energy equation remains visible even when loss ribbons are
 * hidden.
 */
export function BatteryEquation({ input }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const terms = _getTerms(input);
  return (
    <g data-energy-equation="true">
      <BatteryEquationTerms terms={terms} tokens={tokens} />
    </g>
  );
}

type Term = Parameters<typeof BatteryEquationTerms>[0]["terms"][number];

function _createTerm(
  copy: Readonly<Input["copy"]>,
  labelField: keyof Input["copy"],
  valuePath: string[],
  value: number,
  operator: string,
): Term {
  return { label: copy[labelField], labelField, valuePath, value, operator };
}

function _getTerms({ battery, cycle, copy }: Readonly<Input>): Term[] {
  const final = _getFinalStorage(battery, cycle);
  return [
    _createTerm(
      copy,
      "stored",
      ["battery", "initialStoredKwh"],
      battery.initialStoredKwh,
      "+",
    ),
    _createTerm(
      copy,
      "input",
      ["cycle", "chargeInputKwh"],
      cycle.chargeInputKwh,
      "=",
    ),
    _createTerm(copy, "stored", ["cycle"], final, "+"),
    _createTerm(
      copy,
      "delivered",
      ["cycle", "deliveredKwh"],
      cycle.deliveredKwh,
      "+",
    ),
    _createTerm(
      copy,
      "chargeLoss",
      ["cycle", "chargeLossKwh"],
      cycle.chargeLossKwh,
      "+",
    ),
    _createTerm(
      copy,
      "dischargeLoss",
      ["cycle", "dischargeLossKwh"],
      cycle.dischargeLossKwh,
      "",
    ),
  ];
}

function _getFinalStorage(
  battery: Readonly<Input["battery"]>,
  cycle: Readonly<Input["cycle"]>,
): number {
  return (
    battery.initialStoredKwh +
    cycle.chargeInputKwh -
    cycle.chargeLossKwh -
    cycle.deliveredKwh -
    cycle.dischargeLossKwh
  );
}
