import { SeedCaption } from "./SeedCaption";
import type { ReactNode } from "react";

type Props = { captions: ReadonlyArray<Parameters<typeof SeedCaption>[0]> };

/** Measures every authored state in a group of seasonal accounting captions. */
export function SeedCaptionGroup({ captions }: Readonly<Props>): ReactNode {
  return (
    <g>
      {captions.map((caption) => {
        return <SeedCaption key={caption.fit.slotId} {...caption} />;
      })}
    </g>
  );
}
