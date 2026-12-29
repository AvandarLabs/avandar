import { REGISTER_TOP } from "../releaseLayout.constants";
import { getRegisterRowSize } from "./getRegisterRowSize";

/** The middle of a row, by its place in the list from 0. */
export function getRegisterRowY({
  index,
  numRows,
}: Readonly<{ index: number; numRows: number }>): number {
  return REGISTER_TOP + (index + 0.5) * getRegisterRowSize(numRows).height;
}
