import type { Input } from "./GrievanceRemedyRetest.schema";

/**
 * Which hands are at work on a frame. `RemedyActions` and `ComplaintPlacement`
 * draw them, and `RemedyPeople` leaves out the resting arm of whoever a
 * working hand belongs to.
 */
export function getRemedyHandsFromInputAndFrame({
  input,
  frame,
}: Readonly<{ input: Input; frame: number }>): {
  /** The participant's first try of the object. */
  isInitialTest: boolean;
  /** The participant's try after the repair. */
  isRetest: boolean;
  /** The participant puts the complaint marker down. */
  isPlacingComplaint: boolean;
  /** The worker replaces the part. */
  isRepairing: boolean;
} {
  return {
    isInitialTest: frame >= 10 && frame <= 30,
    isRetest:
      frame >= 88 && frame <= 108 && input.testResults.after !== "not-tested",
    isPlacingComplaint: input.showComplaintMarker && frame >= 32 && frame <= 42,
    isRepairing: frame >= 44 && frame <= 78,
  };
}
