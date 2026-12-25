import { getSteadyProgress } from "../../../stock/primitives/getSteadyProgress/getSteadyProgress";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { GraphPacket } from "../../layout/GraphLayout";
import type { Point } from "../../layout/SceneGeometry";
import type { GraphEdge } from "../../scenes.types";
import type { Port, RingedEdge } from "./ringedGraph.types";

/** A packet on its way at one frame. */
export type PacketInFlight = Readonly<{
  key: string;
  middle: Point;
  /** The way it is heading, in degrees clockwise from rightward. */
  heading: number;
  /** How far it has come, in pixels. */
  traveled: number;
}>;

/** A packet that has reached its card and is still shown there. */
export type PacketArrival = Readonly<{
  key: string;
  /** The end of the line at the card that got the packet. */
  port: Port;
  /** Whether it came in through the arrowhead. */
  isAtArrow: boolean;
  opacity: number;
}>;

type FlightOptions = Readonly<{
  frame: number;
  edge: GraphEdge;
  geometry: RingedEdge;
  motion: VideoMotion;
}>;

/** Two packets of one edge may be equal, so its place in the list counts. */
function _getPacketKey({
  edge,
  index,
}: Readonly<{ edge: GraphEdge; index: number }>): string {
  return `${edge.id}-${index}`;
}

function _getArrivalFrame({ atFrame, durationInFrames }: GraphPacket): number {
  return atFrame + durationInFrames;
}

/**
 * The packets of an edge that are on their way at a frame, strictly between
 * the frames they set out and arrive on. A packet sets out with its rim at one
 * card and arrives with its rim at the other, or at the back of the arrowhead.
 */
export function getPacketsInFlight({
  frame,
  edge,
  geometry,
  motion,
}: FlightOptions): PacketInFlight[] {
  const { arrowLength, packet: size } = geometry;
  const [start, end] = [geometry.start.point, geometry.end.point];
  const [dx, dy] = [end.x - start.x, end.y - start.y];
  const length = Math.hypot(dx, dy);
  const near = size.radius;
  const far = Math.max(near, length - arrowLength - size.radius);
  const forward = (Math.atan2(dy, dx) * 180) / Math.PI;
  return (edge.packets ?? []).flatMap((packet, index) => {
    const arrival = _getArrivalFrame(packet);
    if (frame <= packet.atFrame || frame >= arrival) {
      return [];
    }
    const progress = getSteadyProgress({
      frame,
      from: packet.atFrame,
      to: arrival,
      easing: motion.travel.easing,
    });
    const traveled = progress * (far - near);
    const isReverse = packet.direction === "reverse";
    const along = isReverse ? far - traveled : near + traveled;
    return [
      {
        key: _getPacketKey({ edge, index }),
        middle: {
          x: start.x + (dx * along) / length,
          y: start.y + (dy * along) / length,
        },
        heading: isReverse ? forward + 180 : forward,
        traveled,
      },
    ];
  });
}

/** The frame the last packet of a graph arrives on. */
export function getLastArrivalFrame(edges: readonly GraphEdge[]): number {
  return Math.max(
    ...edges.flatMap(({ packets = [] }) => {
      return packets.map(_getArrivalFrame);
    }),
  );
}

/**
 * The arrivals of an edge that are shown at a frame. An arrival shows in full
 * on the frame its packet gets there, holds, and fades. The last arrival of
 * the graph stays, so the finished picture says where the result went.
 */
export function getPacketArrivals({
  frame,
  edge,
  geometry,
  motion,
  lastArrivalFrame,
}: FlightOptions & Readonly<{ lastArrivalFrame: number }>): PacketArrival[] {
  return (edge.packets ?? []).flatMap((packet, index) => {
    const arrival = _getArrivalFrame(packet);
    const fadesAt = arrival + motion.panel;
    const opacity =
      arrival === lastArrivalFrame
        ? 1
        : 1 -
          getSteadyProgress({
            frame,
            from: fadesAt,
            to: fadesAt + motion.chip,
            easing: motion.dissolve.easing,
          });
    if (frame < arrival || opacity <= 0) {
      return [];
    }
    const isReverse = packet.direction === "reverse";
    return [
      {
        key: _getPacketKey({ edge, index }),
        port: isReverse ? geometry.start : geometry.end,
        isAtArrow: !isReverse && edge.arrow !== false,
        opacity,
      },
    ];
  });
}
