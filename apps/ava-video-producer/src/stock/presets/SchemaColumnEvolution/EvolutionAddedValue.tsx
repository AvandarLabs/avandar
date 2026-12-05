import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = {
  id: string;
  label: Parameters<typeof LabelSlots>[0]["labels"][number];
  opacity: number;
  isMissing: boolean;
  fit: TextFitHint;
};
/** Missing evidence remains explicit in the added field. */
export function EvolutionAddedValue({
  id,
  label,
  opacity,
  isMissing,
  fit,
}: Readonly<Props>): ReactNode {
  return (
    <g opacity={opacity} data-missing-value={isMissing ? id : undefined}>
      <LabelSlots labels={[label]} fits={[fit]} />
    </g>
  );
}
