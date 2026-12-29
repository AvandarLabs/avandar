import { Text } from "../../graphics-common/Text";
import { SketchedShape } from "../../primitives/SketchedShape";
import { LANE_LABEL_SIZE } from "./PacketStream.constants";
import type { LaneTrackData } from "./PacketStream.types";
import type { ReactNode } from "react";

type Props = Pick<
  LaneTrackData,
  "lane" | "laneColor" | "laneIndex" | "sketch" | "color" | "shapes" | "stroke"
>;

/** Renders the lane track layer for PacketStream. */
export function LaneTrack({
  lane,
  laneColor,
  laneIndex,
  sketch,
  color,
  shapes,
  stroke,
}: Readonly<Props>): ReactNode {
  return (
    <>
      <Text
        role="field"
        x={64}
        y={lane.y + 5}
        size={LANE_LABEL_SIZE}
        fill={laneColor}
        fit={{
          slotId: `lanes.${laneIndex}.label`,
          fieldPath: ["lanes", laneIndex, "label"],
          width: 150,
          classicReference: { fontId: "courier", fontSize: 16, width: 150 },
        }}
      >
        {lane.label}
      </Text>
      <SketchedShape
        shape={{ kind: "path", d: `M230 ${lane.y} H805` }}
        profile={sketch.shape}
        stroke={color.line}
        strokeWidth={shapes.stroke(stroke.outline)}
      />
    </>
  );
}
