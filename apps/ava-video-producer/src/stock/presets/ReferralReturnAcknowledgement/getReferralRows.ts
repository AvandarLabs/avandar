import type { Input } from "./ReferralReturnAcknowledgement.schema";

/** The vertical places of one referral. */
export type ReferralRow = {
  /** The center of its person. */
  y: number;
  /** Its way out, a line under the person's feet. */
  floorY: number;
  /** The center of its return track, under its way out. */
  trackY: number;
  /** The first baseline of its caption, for a graphic without a ledger. */
  captionY: number;
};

const FIRST_ROW = 162;
const FLOOR_DROP = 19;
const TRACK_DROP = 32.5;
const CAPTION_DROP = 54;
/** The last row each layout has room for, and its most comfortable pitch. */
const WITH_LEDGER = { lastRow: 394, widestPitch: 84 };
const WITH_CAPTIONS = { lastRow: 522, widestPitch: 90 };

/**
 * Rows for one to five referrals. A row holds a person on their way out and,
 * below it, the track their message returns on. Without a ledger it also
 * holds the caption that names its state. Fewer referrals stand further
 * apart. Read by `ReferralReturnAcknowledgement`.
 */
export function getReferralRows({
  referrals,
  showLedger,
}: Readonly<Pick<Input, "referrals" | "showLedger">>): ReferralRow[] {
  const { lastRow, widestPitch } = showLedger ? WITH_LEDGER : WITH_CAPTIONS;
  const pitch = Math.min(
    widestPitch,
    (lastRow - FIRST_ROW) / Math.max(1, referrals.length - 1),
  );
  return referrals.map((_referral, index) => {
    const y = FIRST_ROW + index * pitch;
    return {
      y,
      floorY: y + FLOOR_DROP,
      trackY: y + TRACK_DROP,
      captionY: y + CAPTION_DROP,
    };
  });
}
