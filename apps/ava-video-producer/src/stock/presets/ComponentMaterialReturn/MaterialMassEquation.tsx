import { SceneLabel } from "./SceneLabel";
import type { Input } from "./ComponentMaterialReturn.schema";
import type { getMaterialBalanceFromInput } from "./getMaterialBalanceFromInput";
import type { ReactNode } from "react";

const EQUATION_FIT = {
  slotId: "massEquation",
  fieldPath: ["copy", "unit"],
};

/** Paints the optional balance equation for ComponentMaterialReturn. */
export function MaterialMassEquation({
  input,
  balance,
}: Readonly<{
  input: Input;
  balance: ReturnType<typeof getMaterialBalanceFromInput>;
}>): ReactNode {
  const { returned, replacement, recycle, residue, assembled } = balance;
  return (
    <g data-assembled="quantity" data-quantity={assembled}>
      {input.showMassEquation ? (
        <SceneLabel
          text={`${returned} + ${replacement} = ${assembled} + ${recycle} + ${residue} ${input.copy.unit}`}
          fit={EQUATION_FIT}
          x={45}
          y={566}
          width={865}
          lines={1}
        />
      ) : undefined}
    </g>
  );
}
