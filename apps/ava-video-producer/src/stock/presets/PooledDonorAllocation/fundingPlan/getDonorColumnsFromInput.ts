import { DONORS, POOL, TRAY, CREDIT } from "../fundingStage.constants";
import type { Input } from "../PooledDonorAllocation.schema";

/** Where one donor stands and which way the tray tips. */
export type DonorColumn = {
  left: number;
  right: number;
  /** 1 for a tray that tips to the right, and -1 for one to the left. */
  side: 1 | -1;
  /** The hand, which the tray turns around. */
  handX: number;
  /** From the hand to the end of the tray. */
  length: number;
  /** Where the credits of this donor drop into the pool. */
  portX: number;
};

function _getNarrowest({
  credits,
  index,
}: Readonly<{ credits: number; index: number }>): number {
  return Math.max(
    DONORS.aside + CREDIT.pitch * credits,
    index === 0 ? DONORS.firstNarrowest : DONORS.narrowest,
  );
}

function _keepWithin({
  value,
  least,
  most,
}: Readonly<{ value: number; least: number; most: number }>): number {
  return Math.max(least, Math.min(most, value));
}

/**
 * A column for each donor, as wide as the credits need and with an equal
 * share of what is left over. Donors in the left half tip to the right and
 * the other ones to the left, each into the pool below their own column. So
 * no credit passes over the tray of somebody else.
 */
export function getDonorColumnsFromInput({
  contributions,
}: Readonly<Pick<Input, "contributions">>): DonorColumn[] {
  const narrowest = contributions.map(({ credits }, index) => {
    return _getNarrowest({ credits, index });
  });
  const taken = narrowest.reduce((sum, width) => {
    return sum + width;
  }, 0);
  const room = DONORS.right - DONORS.left - taken;
  const share = room / contributions.length;
  return contributions.map(({ credits }, index) => {
    const before = narrowest.slice(0, index).reduce((sum, width) => {
      return sum + width + share;
    }, 0);
    const left = DONORS.left + before;
    const right = left + narrowest[index] + share;
    const side = index < contributions.length / 2 ? 1 : -1;
    const handX = side === 1 ? left + TRAY.inset : right - TRAY.inset;
    const length = CREDIT.pitch * credits + TRAY.spare;
    const end = handX + side * length * Math.cos(TRAY.tipped);
    const portX = _keepWithin({
      value: end + side * TRAY.start,
      least: POOL.mouth + POOL.portInset,
      most: POOL.right - POOL.portInset,
    });
    return { left, right, side, handX, length, portX };
  });
}
