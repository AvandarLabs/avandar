import { useCardLineInk } from "../../../primitives/RoomyLabel/useCardLineInk";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getPagePoint, PAGE } from "../reviewLayout.constants";
import { ReviewLiteral } from "../ReviewLiteral";
import type { Input } from "../PdfNearestLabelReview.schema";
import type { FigurePlace } from "./getPagePlaces";
import type { ReactNode } from "react";

/** The radius of the point the distances are measured from. */
const POINT_RADIUS = 5;

/** The figure at its place on the page, as it was printed. */
export function FigureOnPage({
  figure,
  place: { fontSize, box, y, leader },
}: Readonly<{ figure: Input["figure"]; place: FigurePlace }>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("hairline");
  const ink = useCardLineInk("surface");
  const point = getPagePoint(figure);
  return (
    <g data-source-token={figure.text}>
      {leader ? (
        <SteadyShape
          shape={{
            kind: "line",
            ...{ x1: point.x, y1: point.y, x2: leader.x, y2: leader.y },
          }}
          profile={sketch.shape}
          stroke={ink}
          strokeWidth={strokeWidth}
        />
      ) : undefined}
      <circle
        data-source-figure="true"
        cx={point.x}
        cy={point.y}
        r={POINT_RADIUS}
        fill={ink}
      />
      <ReviewLiteral
        {...{ fontSize, y }}
        value={figure.text}
        x={box.x}
        slotId="figure.sourceToken"
        bounds={PAGE}
      />
    </g>
  );
}
