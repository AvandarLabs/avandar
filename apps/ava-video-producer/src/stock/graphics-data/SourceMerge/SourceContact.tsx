import { Halo } from "../../graphics-common/Halo";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { DOT_REACH, TRAVEL_FROM } from "./SourceMerge.constants";
import { useMergeLines } from "./useMergeLines";
import type { Point } from "../../graphics-common/graphicCommon.types";
import type { ReactNode } from "react";

type Props = Readonly<{
  index: number;
  frame: number;
  color: string;
  showPackets: boolean;
  tip: Point;
  port: Point;
  contact: number;
}>;

/** One source's traveling dot and the arrived port it leaves behind. */
export function SourceContact({
  index,
  frame,
  color,
  showPackets,
  tip,
  port,
  contact,
}: Props): ReactNode {
  const packet = GraphicThemeHooks.useGraphicProps({
    name: "Packet",
    props: {},
  });
  const { color: colors } = GraphicThemeHooks.useGraphicTokens();
  const lines = useMergeLines();
  const dotRadius = Math.max(packet.radius, lines.route / 2 + DOT_REACH);
  return (
    <>
      {showPackets && frame >= TRAVEL_FROM && frame <= contact ? (
        <g data-merge-dot={index}>
          <Halo cx={tip.x} cy={tip.y} r={dotRadius} color={color} />
          <circle cx={tip.x} cy={tip.y} r={dotRadius} fill={color} />
        </g>
      ) : null}
      {frame >= contact ? (
        <>
          <circle
            data-merge-arrived-ring={index}
            cx={port.x}
            cy={port.y}
            r={packet.radiusSm + lines.port}
            fill={colors.surface}
          />
          <circle
            data-merge-arrived={index}
            cx={port.x}
            cy={port.y}
            r={packet.radiusSm}
            fill={color}
          />
        </>
      ) : null}
    </>
  );
}
