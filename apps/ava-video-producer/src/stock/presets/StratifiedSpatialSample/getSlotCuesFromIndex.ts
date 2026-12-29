import { SAMPLE_CUES } from "./sampleCues.constants";

/** When the parts of one stratum's slot come. */
type SlotCues = {
  /** Its selected sites are ringed on the map. */
  rings: number;
  /** They are ringed in the list. */
  rows: number;
  /** The selected share of its own sites. */
  fraction: number;
  /** The first frame that is not its own any more. */
  end: number;
};

/** The slot of a stratum, by its place in the input. */
export function getSlotCuesFromIndex(index: number): SlotCues {
  const { picks, slot, rows, fraction } = SAMPLE_CUES;
  const start = picks + index * slot;
  return {
    rings: start,
    rows: start + rows,
    fraction: start + fraction,
    end: start + slot,
  };
}
