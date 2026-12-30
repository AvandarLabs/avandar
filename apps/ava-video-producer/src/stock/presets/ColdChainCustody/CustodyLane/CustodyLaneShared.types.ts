import type { Input } from "../ColdChainCustody.schema";
import type { RowPlace, StopPlace } from "../getCustodyLayoutFromInput";
import type { CustodyRowState } from "../getCustodySceneFromFrame";

/** Inputs shared by the CustodyLane visuals. */
export type Props = {
  crate: Input["crates"][number];
  index: number;
  place: RowPlace;
  stops: readonly StopPlace[];
  state: CustodyRowState;
  /** How strong the outlines around open facts are, if there are any now. */
  emphasis: number | undefined;
  accent: string;
  input: Input;
};
