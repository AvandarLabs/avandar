import { Halo } from "../../graphics-common/Halo";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { MERGE } from "./SourceMerge.constants";
import type { ReactNode } from "react";

type Props = Readonly<{ tipX: number; accent: string }>;

/** The outgoing trace's traveling dot, on its front's tip. */
export function OutputDot({ tipX, accent }: Props): ReactNode {
  const packet = GraphicThemeHooks.useGraphicProps({
    name: "Packet",
    props: {},
  });
  return (
    <g data-merge-output-dot="true">
      <Halo cx={tipX} cy={MERGE.y} r={packet.radius} color={accent} />
      <circle cx={tipX} cy={MERGE.y} r={packet.radius} fill={accent} />
    </g>
  );
}
