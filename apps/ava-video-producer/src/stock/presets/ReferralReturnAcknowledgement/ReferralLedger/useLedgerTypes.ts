import { LEDGER_MARKER, REFERRAL_ROOMS } from "../referralRooms.constants";
import { useThemedType, type ThemedType } from "../useThemedType";
import type { Input } from "../ReferralReturnAcknowledgement.schema";
import type { ReferralLedgerColumn } from "./getReferralLedgerColumns";

/**
 * One size for all quantities of the ledger and one for all of their names,
 * as far as every column has room. Read by `ReferralLedger`.
 */
export function useLedgerTypes({
  columns,
  copy,
}: Readonly<{
  columns: readonly ReferralLedgerColumn[];
  copy: Input["copy"];
}>): { labelType: ThemedType; valueType: ThemedType } {
  return {
    labelType: useThemedType({
      step: "3xs",
      rooms: columns.map(({ category, width }) => {
        return { ...REFERRAL_ROOMS.label, width, text: copy[category] };
      }),
    }),
    valueType: useThemedType({
      step: "xl",
      rooms: columns.map(({ value, width }) => {
        const room = width - LEDGER_MARKER.width;
        return { ...REFERRAL_ROOMS.value, width: room, text: value };
      }),
    }),
  };
}
