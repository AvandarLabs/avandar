import {
  getMaterialBalanceFromInput,
  getWrittenMass,
} from "./getMaterialBalanceFromInput";
import type { Input } from "./ComponentMaterialReturn.schema";

/** A mass with its unit, as every label writes it. */
export function getMassText({
  massKg,
  unit,
}: Readonly<{ massKg: number; unit: string }>): string {
  return `${getWrittenMass(massKg)} ${unit}`;
}

/** A part's number and name, with its mass if that has no room on the part. */
export function getLegendText({
  index,
  label,
  mass,
}: Readonly<{
  index: number;
  label: string;
  mass: string | undefined;
}>): string {
  const words = [label, mass].filter(Boolean).join(", ");
  return `${index + 1}. ${words}`;
}

/** The balance of all masses in one line. */
export function getEquationText(input: Readonly<Input>): string {
  const { returned, replacement, assembled, recycle, residue } =
    getMaterialBalanceFromInput(input);
  return `${returned} + ${replacement} = ${assembled} + ${recycle} + ${residue} ${input.copy.unit}`;
}
