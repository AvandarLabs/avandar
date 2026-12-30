import type { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import type { ComponentProps } from "react";

/** How an outline of the base is drawn. */
export type FoundationOutline = Pick<
  ComponentProps<typeof SteadyShape>,
  "profile" | "stroke" | "strokeWidth"
>;

/** One blank piece of the base and how far it is from its place. */
export type FoundationPieceShape = {
  side: "left" | "right" | "continuous";
  x: number;
  width: number;
  offset: { x: number; y: number };
};
