import { SNAPSHOT_CUES } from "./snapshotCues.constants";

/**
 * The frame on which one chosen row sets out and the one it arrives on. Rows
 * share the same frames in the order of the choice, one after the other. For
 * example, two rows arrive on f65 and f87.
 */
export function getSnapshotRowSpan({
  index,
  numRows,
}: Readonly<{ index: number; numRows: number }>): {
  from: number;
  contact: number;
} {
  const { copy, copyFrames } = SNAPSHOT_CUES;
  const getContact = (numArrived: number): number => {
    return copy + Math.ceil((copyFrames * numArrived) / numRows) - 1;
  };
  return { from: getContact(index) + 1, contact: getContact(index + 1) };
}
