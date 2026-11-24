import { useContext } from "react";
import { CheckedLabels } from "../../primitives/CheckedLabels/CheckedLabels";
import { StockTextSlotsContext } from "../../primitives/StockTextSlotsContext";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "./SchemaColumnEvolution.schema";
import type { ReactNode } from "react";

type Props = { input: Input; frame: number };
/** Optional version captions leave the evidence boundary visible. */
export function EvolutionCaptions({
  input,
  frame,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const slots = useContext(StockTextSlotsContext);
  if (!slots) {
    throw new Error("Missing stock text slots provider");
  }
  return (
    <g>
      {input.showVersionLabels ? (
        <CheckedLabels
          slots={slots}
          ids={["phaseLabels.before", "phaseLabels.expanded"]}
        />
      ) : null}
      {input.showVersionLabels && frame >= 132 ? (
        <g opacity={motion.reveal(frame, 132)}>
          <CheckedLabels slots={slots} ids={["phaseLabels.later"]} />
        </g>
      ) : null}
      <CheckedLabels slots={slots} ids={["evidenceLabel"]} />
    </g>
  );
}
