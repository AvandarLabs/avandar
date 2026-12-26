import { LABEL_ROOMS } from "../labelRooms.constants";
import { getNumberOpacities } from "./getNumberOpacities";
import {
  EDGES,
  getEdgeText,
  getOverlayTicks,
  getRestingEdgeTexts,
  hasNamedEdges,
  type AxisTransform,
} from "./getOverlayAxis";
import { OverlayNumber } from "./OverlayNumber";
import { useNumberWidth } from "./useNumberWidth";
import type { RoomyType } from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { Axis } from "../registrationPlaces.constants";
import type { ReactNode } from "react";

type Props = {
  axis: Axis;
  transform: AxisTransform;
  progress: number;
  color: string;
  type: RoomyType;
};

/** The numbers along an axis on one frame, each with its text and place. */
function useOverlayNumbers({
  axis,
  transform,
  progress,
  type,
}: Readonly<Omit<Props, "color">>) {
  const getWidth = useNumberWidth(type);
  const getSize = (text: string): number => {
    return axis === "x" ? getWidth(text) : type.fontSize;
  };
  const ticks = getOverlayTicks({ transform, progress });
  const sizes = ticks.map(({ value }) => {
    return getSize(String(value));
  });
  const opacities = getNumberOpacities({
    ticks,
    sizes,
    // The same on every frame, so no number leaves when decimals appear.
    edgeSize: Math.max(
      ...sizes,
      ...getRestingEdgeTexts(transform).map(getSize),
    ),
  });
  const edges = hasNamedEdges(ticks)
    ? EDGES.map((edge) => {
        return { edge, text: getEdgeText({ edge, transform, progress }) };
      })
    : [];
  return { ticks, opacities, edges };
}

/** The second grid's numbers along one edge of the first grid. */
export function OverlayAxis({ color, ...options }: Readonly<Props>): ReactNode {
  const { axis, type } = options;
  const { ticks, opacities, edges } = useOverlayNumbers(options);
  return (
    <g>
      {ticks.map(({ value, at }, index) => {
        return opacities[index] > 0 ? (
          <g
            key={value}
            data-overlay-number={`${axis}:${value}`}
            opacity={opacities[index]}
          >
            <OverlayNumber
              {...{ axis, at, color, type }}
              text={String(value)}
              width={LABEL_ROOMS.number.width}
              name={String(value)}
            />
          </g>
        ) : null;
      })}
      {edges.map(({ edge, text }) => {
        return (
          <g key={edge} data-overlay-edge={`${axis}:${edge}`}>
            <OverlayNumber
              {...{ axis, text, color, type }}
              at={edge}
              width={LABEL_ROOMS.edge.width}
              name={`edge.${edge}`}
            />
          </g>
        );
      })}
    </g>
  );
}
