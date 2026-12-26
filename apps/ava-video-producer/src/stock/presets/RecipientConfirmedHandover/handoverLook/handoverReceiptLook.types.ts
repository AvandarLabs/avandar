import type { TextFitContainer } from "../../../textFit/textFit.types";

/** The master paper and ink, shared with the two copies. */
export type HandoverReceiptLook = {
  paper: string;
  ink: string;
  countInk: string;
  strokeWidth: number;
  container: TextFitContainer;
  line: string;
};
