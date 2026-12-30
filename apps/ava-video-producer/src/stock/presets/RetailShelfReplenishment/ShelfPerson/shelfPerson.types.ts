import type { PersonPose } from "../shopMotion/getRetailerPose";

/** One of the two people at a frame, for their body and for their hand. */
export type ShelfPersonProps = {
  role: "retailer" | "shopper";
  pose: PersonPose;
  color: string;
};
