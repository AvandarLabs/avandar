import { Halo } from "../../graphics-common/Halo";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { DOT_REACH, MERGE } from "./SourceMerge.constants";
import { useMergeLines } from "./useMergeLines";
import type { ReactNode } from "react";

type Props = { tipX: number; accent: string };

/** The outgoing trace's traveling dot, on its front's tip. */
export function OutputDot({ tipX, accent }: Readonly<Props>): ReactNode {
  const packet = GraphicThemeHooks.useGraphicProps({
    name: "Packet",
    props: {},
  });
  const { output } = useMergeLines();
  const radius = Math.max(packet.radius, output / 2 + DOT_REACH);
  return (
    <g data-merge-output-dot="true">
      <Halo cx={tipX} cy={MERGE.y} r={radius} color={accent} />
      <circle cx={tipX} cy={MERGE.y} r={radius} fill={accent} />
    </g>
  );
}
