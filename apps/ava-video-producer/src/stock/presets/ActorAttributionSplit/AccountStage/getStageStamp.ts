import { propEq } from "@avandar/utils";
import { STAMP } from "../attributionLayout.constants";
import { getStampY } from "../attributionPlaceHelpers";
import type { Input } from "../ActorAttributionSplit.schema";

/** The account a stamp on the stage shows, and where the stamp stands. */
export function getStageStamp({
  input,
  accountId,
  owner,
}: Readonly<{
  input: Input;
  accountId: string;
  owner: number | "shared";
}>): {
  accountIndex: number;
  label: string;
  bounds: { x: number; y: number; width: number; height: number };
} {
  const accountIndex = input.accounts.findIndex(propEq("id", accountId));
  return {
    accountIndex,
    label: input.accounts[accountIndex].label,
    bounds: { ...STAMP, y: getStampY(owner) - STAMP.height / 2 },
  };
}
