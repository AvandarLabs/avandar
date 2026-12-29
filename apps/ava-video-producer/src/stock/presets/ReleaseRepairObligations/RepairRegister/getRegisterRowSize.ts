/** The most rows that are set in larger letters. */
const FEW = 2;

/** The height of a row and the size of its words, by the number of rows. */
export function getRegisterRowSize(numRows: number): {
  height: number;
  step: "xs" | "3xs";
} {
  return numRows <= FEW
    ? { height: 40, step: "xs" }
    : { height: 34, step: "3xs" };
}
