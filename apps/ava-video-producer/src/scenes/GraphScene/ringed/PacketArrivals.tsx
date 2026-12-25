import { propEq } from "@avandar/utils";
import { ArrivalMark } from "./ArrivalMark";
import { getLastArrivalFrame, getPacketArrivals } from "./getPacketFlight";
import type { VideoMotion } from "../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { GraphEdge, GraphNode } from "../../scenes.types";
import type { RingedGraph } from "./ringedGraph.types";
import type { ComponentProps, ReactNode } from "react";

type Props = Readonly<{
  frame: number;
  nodes: readonly GraphNode[];
  edges: readonly GraphEdge[];
  ringed: RingedGraph;
  motion: VideoMotion;
}> &
  Pick<
    ComponentProps<typeof ArrivalMark>,
    "sketch" | "edgeWidth" | "cardPadding"
  >;

/** The marks for every packet of a graph that has just arrived. */
export function PacketArrivals({
  frame,
  nodes,
  edges,
  ringed,
  motion,
  ...look
}: Props): ReactNode {
  const { geometries, colors } = ringed;
  const lastArrivalFrame = getLastArrivalFrame(edges);
  return edges.flatMap((edge) => {
    const geometry = geometries.get(edge.id)!;
    return getPacketArrivals({
      frame,
      edge,
      geometry,
      motion,
      lastArrivalFrame,
    }).map((arrival) => {
      const cardId = arrival.port === geometry.end ? edge.to : edge.from;
      const card = nodes.find(propEq("id", cardId))!;
      return (
        <ArrivalMark
          key={arrival.key}
          {...look}
          arrival={arrival}
          rimWidth={geometry.packet.rimWidth}
          colors={card.frame === "ticks" ? colors.ticks : colors.card}
        />
      );
    });
  });
}
