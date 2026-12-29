import { getCueOpacity } from "../../primitives/getCueOpacity";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { REASONS_CUE, REASONS_READ_BY } from "./argumentSchedule";
import { PlacedText } from "./PlacedText";
import type { PlacedLabel } from "./useArgumentLayout";
import type { ReactNode } from "react";

type Props = { frame: number; label: PlacedLabel };

/** What the reasons have in common, in a strip of its own under the cards. */
export function PremiseHeading({ frame, label }: Readonly<Props>): ReactNode {
  const { reveal } = GraphicThemeHooks.useGraphicMotion();
  return (
    <g
      opacity={getCueOpacity({
        frame,
        cue: REASONS_CUE,
        fullBy: REASONS_READ_BY,
        step: reveal,
      })}
    >
      <PlacedText label={label} />
    </g>
  );
}
