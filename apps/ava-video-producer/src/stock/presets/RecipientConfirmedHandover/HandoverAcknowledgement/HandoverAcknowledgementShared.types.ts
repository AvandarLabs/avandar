import type { TextFitContainer } from "../../../textFit/textFit.types";
import type { Input } from "../RecipientConfirmedHandover.schema";
/** Inputs shared by the HandoverAcknowledgement visuals. */
export type Props = {
  input: Input;
  frame: number;
  confirmedAt: number;
  ink: string;
  accent: string;
  container: TextFitContainer;
};
