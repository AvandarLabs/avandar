import { CueFadeIn } from "../../../primitives/CueFadeIn/CueFadeIn";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { useQuietLineColor } from "../../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ENTRY_CUES } from "../attributionCues.constants";
import { getEntryAccount, getGuidePath } from "../getAttributionPlaces";
import type { Input } from "../ActorAttributionSplit.schema";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  input: Input;
  event: Input["events"][number];
  index: number;
  accent: string;
};

/** Who acts and which stamp they use, while their mark is on its way. */
export function ActionGuide({
  frame,
  input,
  event,
  index,
  accent,
}: Readonly<Props>): ReactNode {
  const { sketch, dash } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("hairline");
  const stroke = useQuietLineColor({ accent, on: "ground" });
  const { leave, land, write } = ENTRY_CUES[index];
  const { personIndex } = getEntryAccount({ input, event });
  return frame >= write ? null : (
    <CueFadeIn
      data-action-guide={event.id}
      frame={frame}
      cue={leave}
      last={land}
      step="press"
    >
      <SteadyShape
        shape={{
          kind: "path",
          d: getGuidePath({ personIndex, phase: event.phase }),
        }}
        profile={sketch.shape}
        stroke={stroke}
        strokeWidth={strokeWidth}
        strokeDasharray={dash.guide.join(" ")}
      />
    </CueFadeIn>
  );
}
