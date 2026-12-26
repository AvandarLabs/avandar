import { getPaintedWidthFromLayout } from "../../../primitives/LabelInRoom/getPaintedWidthFromLayout";
import { getRoomyLabelLayout } from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { LABEL_ROOMS } from "../labelRooms.constants";
import { GRID, type Axis } from "../registrationPlaces.constants";
import { getNumberOpacities } from "./getNumberOpacities";
import {
  getEdgeText,
  getOverlayTicks,
  hasNamedEdges,
  type AxisTransform,
} from "./getOverlayAxis";
import { OverlayNumber } from "./OverlayNumber";
import type { RoomyType } from "../../../primitives/RoomyLabel/getRoomyTypeFromRooms";
import type { ReactNode } from "react";

type Props = {
  axis: Axis;
  transform: AxisTransform;
  progress: number;
  color: string;
  type: RoomyType;
};

const EDGES = [0, GRID.most] as const;

/** Measures the room that numbers take along an axis, letter spacing too. */
function useNumberSizes({
  axis,
  type: { fontSize },
}: Readonly<Pick<Props, "axis" | "type">>): (text: string) => number {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.data;
  const { width, maxLines } = LABEL_ROOMS.number;
  return (text) => {
    if (axis === "y") {
      return fontSize;
    }
    const layout = getRoomyLabelLayout({
      text,
      width: GRID.size,
      maxLines,
      role,
      fontSize,
    });
    return layout ? Math.min(width, getPaintedWidthFromLayout(layout)) : width;
  };
}

/** The numbers along an axis on one frame, each with its text and place. */
function useOverlayNumbers({
  axis,
  transform,
  progress,
  type,
}: Readonly<Omit<Props, "color">>) {
  const getSize = useNumberSizes({ axis, type });
  const ticks = getOverlayTicks({ transform, progress });
  const edges = hasNamedEdges(ticks)
    ? EDGES.map((edge) => {
        return { edge, text: getEdgeText({ edge, transform, progress }) };
      })
    : [];
  const opacities = getNumberOpacities({
    ticks,
    sizes: ticks.map(({ value }) => {
      return getSize(String(value));
    }),
    edgeSize: Math.max(
      0,
      ...edges.map(({ text }) => {
        return getSize(text);
      }),
    ),
  });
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
              name={`edge.${edge}`}
            />
          </g>
        );
      })}
    </g>
  );
}
