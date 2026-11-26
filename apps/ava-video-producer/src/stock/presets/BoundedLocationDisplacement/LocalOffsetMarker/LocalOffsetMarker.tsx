import { Motion } from "../../../../motion";
import { Text } from "../../../graphics-common/Text";
import { useStockRawTextSlot } from "../../../primitives/useStockRawTextSlot";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  LocalOffsetShapes,
  type LocalOffsetGeometry,
} from "./LocalOffsetShapes";
import type { VideoMotion } from "../../../../videoTheme/makeVideoMotionFromTokens/makeVideoMotionFromTokens";
import type { Input } from "../BoundedLocationDisplacement.schema";
import type { ReactNode } from "react";

type GetOffsetGeometryArguments = Pick<Props, "location" | "frame"> & {
  motion: VideoMotion;
};

type Props = {
  location: Input["locations"][number];
  index: number;
  showOriginal: boolean;
  frame: number;
  accent: string;
};

function _getOffsetGeometry({
  location,
  frame,
  motion,
}: Readonly<GetOffsetGeometryArguments>): LocalOffsetGeometry {
  const progress = motion.ramp(
    frame,
    13,
    motion.scale(57),
    motion.travel.easing,
  );
  const source = { cx: 60 + location.x * 3.2, cy: 180 + location.y * 2.2 };
  const displaced = {
    cx: 60 + (location.x + location.offsetX) * 3.2,
    cy: 180 + (location.y + location.offsetY) * 2.2,
  };
  const vector = {
    x1: source.cx,
    y1: source.cy,
    x2: Motion.mix({ t: progress, from: source.cx, to: displaced.cx }),
    y2: Motion.mix({ t: progress, from: source.cy, to: displaced.cy }),
  };
  return { progress, source, displaced, vector };
}

/** Bounded vector and source identity remain inside the retained local map. */
export function LocalOffsetMarker({
  location,
  index,
  showOriginal,
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const motion = GraphicThemeHooks.useGraphicMotion();
  const slot = useStockRawTextSlot(`locations.${index}.localIndex`);
  const offset = _getOffsetGeometry({ location, frame, motion });
  return (
    <g>
      <LocalOffsetShapes
        location={location}
        showOriginal={showOriginal}
        accent={accent}
        offset={offset}
      />
      <Text
        x={offset.displaced.cx}
        y={offset.displaced.cy + 4}
        role="data"
        slotContext={slot}
      >
        {index + 1}
      </Text>
    </g>
  );
}
