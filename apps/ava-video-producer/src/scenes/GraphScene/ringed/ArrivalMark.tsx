import { SteadyShape } from "../../../stock/primitives/SteadyShape/SteadyShape";
import type { ResolvedVideoSemantic } from "../../../videoTheme/videoTheme.types";
import type { PacketArrival } from "./packetFlightHelpers";
import type { ReactNode } from "react";

/** The room kept between an arrival's mark and the words of its card. */
const GAP_TO_WORDS = 4;

/** The narrowest mark that can still be seen, on a card without padding. */
const LEAST_WIDTH = 4;

type Props = {
  arrival: PacketArrival;
  /** Width of the rim of the packet that arrived. */
  rimWidth: number;
  colors: ResolvedVideoSemantic["color"]["scene"];
  sketch: ResolvedVideoSemantic["sketch"]["shape"];
  edgeWidth: number;
  /** Room between the edge of a card and its words. */
  cardPadding: number;
};

/**
 * The lit place on a card's edge where a packet has just arrived, in the
 * colors and rim of the packet. It lies inside the card, so an arrowhead that
 * points there stays whole.
 */
export function ArrivalMark({
  arrival,
  rimWidth,
  colors,
  sketch,
  edgeWidth,
  cardPadding,
}: Readonly<Props>): ReactNode {
  const { key, port, isAtArrow, opacity } = arrival;
  const { point, inward, markLength } = port;
  // An arrowhead's tip reaches one line weight into the card.
  const inset = isAtArrow ? edgeWidth : 0;
  const width = Math.min(
    rimWidth * 4,
    Math.max(LEAST_WIDTH, cardPadding - inset - GAP_TO_WORDS),
  );
  const x = point.x + inward.x * (inset + width / 2);
  const y = point.y + inward.y * (inset + width / 2);
  const half = Math.max(0, markLength - width) / 2;
  const outline = {
    shape: {
      kind: "line",
      x1: x - inward.y * half,
      y1: y - inward.x * half,
      x2: x + inward.y * half,
      y2: y + inward.x * half,
    },
    profile: sketch,
    strokeLinecap: "round",
  } as const;
  return (
    <g data-graph-arrival={key} opacity={opacity}>
      <SteadyShape
        {...outline}
        stroke={colors.foreground}
        strokeWidth={width}
      />
      <SteadyShape {...outline} stroke={colors.brand} strokeWidth={width / 2} />
    </g>
  );
}
