import type { ContinuityBeat } from "./continuitySchema";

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
