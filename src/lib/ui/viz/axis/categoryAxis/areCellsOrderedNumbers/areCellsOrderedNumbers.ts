import { isDefined } from "@avandar/utils";
import { getFiniteNumberFromCell } from "@/lib/ui/viz/axis/getFiniteNumberFromCell";

/**
 * Whether a column's cells are all numbers that only go up or only go down,
 * such as a year column. A chart may skip labels along such an axis, because
 * a reader can fill in what lies between.
 */
export function areCellsOrderedNumbers(cells: readonly unknown[]): boolean {
  const numbers = cells.map(getFiniteNumberFromCell).filter(isDefined);
  if (numbers.length < 2 || numbers.length !== cells.length) {
    return false;
  }
  const steps = numbers.slice(1).map((number, index) => {
    return Math.sign(number - numbers[index]!);
  });
  return steps.every((step) => {
    return step !== 0 && step === steps[0];
  });
}
