import type { StagePoint } from "../coordinationPlan/coordinationPlan.types";
import type { HeldRod } from "../coordinationPlan/getRodFromMarker";

/** What the plan says at a moment: before, during or after the one move. */
export type PlanState = "initial" | "transit" | "agreed";

/** Someone at the near edge of the table with a planning rod. */
export type PersonPose = HeldRod & Readonly<{ shoulder: StagePoint }>;

/** Where everything that moves is on one frame. */
export type CoordinationPose = Readonly<{
  state: PlanState;

  /** The center of the one marker that moves. */
  marker: StagePoint;
  handler: PersonPose;
  representative: PersonPose;

  /** How brightly the chosen place is lit, from 0 to 1. */
  light: number;
}>;
