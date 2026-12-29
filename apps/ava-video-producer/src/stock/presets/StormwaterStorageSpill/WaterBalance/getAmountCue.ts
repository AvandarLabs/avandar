import { STORMWATER_CUES } from "../stormwaterCues.constants";
import type { WaterDestination } from "./waterDestinations.constants";

/** The frame from which the amount of a destination is known. */
export function getAmountCue(destination: WaterDestination): number {
  const { drained, held, spilled } = STORMWATER_CUES;
  return {
    infiltration: drained,
    discharge: drained,
    detained: held,
    overflow: spilled,
  }[destination];
}
