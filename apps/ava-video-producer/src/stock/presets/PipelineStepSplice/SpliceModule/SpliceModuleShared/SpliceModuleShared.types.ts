import type { SpliceStep } from "../../getSpliceGeometryFromInputAndFrame";
/** Inputs shared by the SpliceModule visuals. */
export type Props = {
  step: SpliceStep;
  index: number;
  /** How visible the card is, from 0 to 1. */
  opacity: number;
  accent: string;
};
