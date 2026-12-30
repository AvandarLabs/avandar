import { getCueOpacity } from "../../../primitives/getCueOpacity";
import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { JUNCTION } from "../detourPathHelpers";
import { DEPARTURE_CUE, ROUTE_DIMMED_BY } from "../detourSchedule";
import { REFERENCE, USUAL_ROUTE } from "../detourStage.constants";
import type { ReactNode } from "react";

type Props = {
  frame: number;
  /** The graphic's own SVG ID. */
  id: string;
  lineWidth: number;
  showStandardReference: boolean;
};

/** The route before the switch and past it, with how much each shows. */
function useRouteParts(
  frame: number,
): Array<{ name: string; x: number; width: number; opacity: number }> {
  const { alpha } = GraphicThemeHooks.useGraphicTokens();
  const { reveal } = GraphicThemeHooks.useGraphicMotion();
  const dimming = getCueOpacity({
    frame,
    cue: DEPARTURE_CUE,
    fullBy: ROUTE_DIMMED_BY,
    step: reveal,
  });
  return [
    { name: "before", x: 0, width: JUNCTION.x, opacity: 1 },
    {
      name: "after",
      x: JUNCTION.x,
      width: 960 - JUNCTION.x,
      opacity: 1 - (1 - alpha.dimmed) * dimming,
    },
  ];
}

/**
 * The usual route, whole at all times. Its part past the switch steps back
 * once the case leaves it. Both parts are the same line behind a clip, so no
 * hand-drawn theme shows a seam between them.
 */
export function UsualRoute({
  frame,
  id,
  lineWidth,
  showStandardReference,
}: Readonly<Props>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const parts = useRouteParts(frame);
  return (
    <g>
      {parts.map(({ name, x, width, opacity }) => {
        const clipId = `${id}-usual-route-${name}`;
        return (
          <g key={name} data-usual-route={name} opacity={opacity}>
            <clipPath id={clipId}>
              <rect x={x} y={0} width={width} height={600} />
            </clipPath>
            <g clipPath={`url(#${clipId})`}>
              <g data-standard-route="true">
                <SteadyShape
                  shape={{ kind: "path", d: USUAL_ROUTE }}
                  profile={sketch.shape}
                  stroke={color.inactive}
                  strokeWidth={lineWidth}
                />
              </g>
            </g>
            {name === "after" && showStandardReference ? (
              <circle
                data-standard-reference="true"
                {...REFERENCE}
                fill={color.inactive}
              />
            ) : null}
          </g>
        );
      })}
    </g>
  );
}
