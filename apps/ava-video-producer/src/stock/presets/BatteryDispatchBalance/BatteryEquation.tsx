import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { BatteryEquationTerms } from "./BatteryEquationTerms/BatteryEquationTerms";
import type { ReactNode } from "react";

const TERM_KEYS = [
  "initialStored",
  "chargeInput",
  "finalStored",
  "delivered",
  "chargeLoss",
  "dischargeLoss",
] as const;

/**
 * The complete energy equation remains visible even when loss ribbons are
 * hidden.
 */
export function BatteryEquation(): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return (
    <g data-energy-equation="true">
      <BatteryEquationTerms termKeys={TERM_KEYS} tokens={tokens} />
    </g>
  );
}
