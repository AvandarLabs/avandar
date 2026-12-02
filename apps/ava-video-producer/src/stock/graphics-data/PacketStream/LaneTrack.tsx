import { getFitFromSlot } from "../../textFit/getFitFromSlot";
import { Text } from "../../graphics-common/Text";
import { getPacketStreamLaneLayout } from "../../presets/PacketStream/getPacketStreamLaneLayout";
import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { LANE_LABEL_SIZE } from "./PacketStream.constants";
import type { LaneTrackData } from "./PacketStream.types";
import type { ReactNode } from "react";

type Props = LaneTrackData & { laneIndex: number };

/** Renders the lane track layer for PacketStream. */
export function LaneTrack({
  lane,
  laneIndex,
  laneColor,
  sketch,
  color,
  shapes,
  stroke,
}: Readonly<Props>): ReactNode {
  const { label } = getPacketStreamLaneLayout({
    label: lane.label,
    index: laneIndex,
    theme: GraphicThemeHooks.useGraphicTheme(),
  });
  return (
    <>
      <Text
        role="field"
        x={label.x}
        y={label.y}
        fit={getFitFromSlot(label)}
        size={LANE_LABEL_SIZE}
        fill={laneColor}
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
