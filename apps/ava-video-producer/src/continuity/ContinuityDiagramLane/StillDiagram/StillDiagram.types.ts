import type { ContinuityBeat } from "../../continuitySchema/continuitySchema";

/** The authored diagram a `StillDiagram` draws. */
export type StillDiagramSource = Extract<
  ContinuityBeat["content"],
  { kind: "composite" }
>["diagrams"][number];
