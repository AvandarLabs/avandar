import { SeedCaption } from "./SeedCaption";
import type { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { ReactNode } from "react";

type Label = Parameters<typeof LabelSlots>[0]["labels"][number];
type Props = { labels: readonly Label[]; fits: readonly TextFitHint[] };

/** Measures every authored state in a group of seasonal accounting captions. */
export function SeedCaptionGroup({ labels, fits }: Readonly<Props>): ReactNode {
  return (
    <g>
      {labels.map((label, index) => {
        const fit = fits[index];
        return <SeedCaption key={fit.slotId} label={label} fit={fit} />;
      })}
    </g>
  );
}
