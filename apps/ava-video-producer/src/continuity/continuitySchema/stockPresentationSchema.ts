import { z } from "zod";
import type { ContinuityBeat } from "./continuitySchema";

/**
 * How a film presents a stock beat's diagram, where that is the film's choice
 * and not part of the diagram's request. Leave it out for the diagram as the
 * preset draws it.
 */
export const stockPresentationSchema: z.ZodObject<
  { routeSummary: z.ZodLiteral<"deferred"> },
  z.core.$strict
> = z.strictObject({
  /**
   * `node-traversal` only. "deferred" shows its route summary whole, once the
   * walk has reached the last node. Without it the summary grows by one name
   * at each step. A request that hides its summary still draws none.
   */
  routeSummary: z.literal("deferred"),
});

/** Check that a presentation is one the beat's preset can draw. */
export function validateBeatPresentation({
  beat: { content },
  issue,
}: Readonly<{ beat: ContinuityBeat; issue: (message: string) => void }>): void {
  if (
    content.kind === "stock" &&
    content.presentation &&
    content.request.preset !== "node-traversal"
  ) {
    issue("Only a node-traversal diagram has a route summary to defer");
  }
}
