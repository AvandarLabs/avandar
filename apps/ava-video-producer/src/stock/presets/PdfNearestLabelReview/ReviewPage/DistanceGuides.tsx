import { Motion } from "../../../../motion";
import { useCardLineInk } from "../../../primitives/RoomyLabel/useCardLineInk";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { MEASURE_CUE } from "../reviewCues.constants";
import { getPagePoint } from "../reviewLayout.constants";
import { useCueTravel } from "../useCueTravel";
import type { Input } from "../PdfNearestLabelReview.schema";
import type { ReactNode } from "react";

/** Both distances, drawn alike and at once from the figure to its names. */
export function DistanceGuides({
  input: { figure, labels },
  frame,
}: Readonly<{ input: Input; frame: number }>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("default");
  const ink = useCardLineInk("surface");
  const t = useCueTravel({ frame, ...MEASURE_CUE });
  if (frame < MEASURE_CUE.cue) {
    return null;
  }
  const from = getPagePoint(figure);
  return labels.map((label) => {
    const to = getPagePoint(label);
    return (
      <g key={label.id} data-distance-guide={label.id}>
        <SteadyShape
          shape={{
            kind: "line",
            x1: from.x,
            y1: from.y,
            x2: Motion.mix({ t, from: from.x, to: to.x }),
            y2: Motion.mix({ t, from: from.y, to: to.y }),
          }}
          profile={sketch.shape}
          stroke={ink}
          strokeWidth={strokeWidth}
        />
      </g>
    );
  });
}
