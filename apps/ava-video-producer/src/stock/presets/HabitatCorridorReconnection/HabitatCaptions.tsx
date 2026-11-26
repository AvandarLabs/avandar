import { HabitatCaptionSlots } from "./HabitatCaptionSlots/HabitatCaptionSlots";
import type { Input } from "./HabitatCorridorReconnection.schema";
import type { ReactNode } from "react";

/** Inputs for HabitatCaptions. */
type Props = { input: Input };

/** Visible plan status and qualifications stay tied to authored content. */
export function HabitatCaptions({ input }: Readonly<Props>): ReactNode {
  const slotIds = [
    "copy.map",
    `copy.${input.decision.stage}`,
    "corridor.label",
    "corridor.dimensions",
    "copy.lengthUnit",
    "copy.crossing",
    "copy.barrier",
    "copy.disclaimer",
    ...(input.showIllustrativeTraversal ? ["copy.traversal"] : []),
  ];
  return (
    <g>
      <HabitatCaptionSlots slotIds={slotIds} />
    </g>
  );
}
