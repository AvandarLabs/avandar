import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { BatteryEquationTerms } from "./BatteryEquationTerms";
import type { Input } from "./BatteryDispatchBalance.schema";
import type { ReactNode } from "react";

/** Inputs for BatteryEquation. */
type Props = { input: Input };
type Term = Parameters<typeof BatteryEquationTerms>[0]["terms"][number];

function _getFinalStorage({ battery, cycle }: Readonly<Input>): number {
  return (
    battery.initialStoredKwh +
    cycle.chargeInputKwh -
    cycle.chargeLossKwh -
    cycle.deliveredKwh -
    cycle.dischargeLossKwh
  );
}

function _getTerms(input: Readonly<Input>): Term[] {
  const { battery, cycle, copy } = input;
  const terms: Array<Omit<Term, "label">> = [
    {
      labelField: "stored",
      valuePath: ["battery", "initialStoredKwh"],
      value: battery.initialStoredKwh,
      operator: "+",
    },
    {
      labelField: "input",
      valuePath: ["cycle", "chargeInputKwh"],
      value: cycle.chargeInputKwh,
      operator: "=",
    },
    {
      labelField: "stored",
      valuePath: ["cycle"],
      value: _getFinalStorage(input),
      operator: "+",
    },
    {
      labelField: "delivered",
      valuePath: ["cycle", "deliveredKwh"],
      value: cycle.deliveredKwh,
      operator: "+",
    },
    {
      labelField: "chargeLoss",
      valuePath: ["cycle", "chargeLossKwh"],
      value: cycle.chargeLossKwh,
      operator: "+",
    },
    {
      labelField: "dischargeLoss",
      valuePath: ["cycle", "dischargeLossKwh"],
      value: cycle.dischargeLossKwh,
      operator: "",
    },
  ];
  return terms.map((term) => {
    return { ...term, label: copy[term.labelField] };
  });
}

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
