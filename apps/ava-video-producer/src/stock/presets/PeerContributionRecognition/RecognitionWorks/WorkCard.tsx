import { SteadyRect } from "../../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CARD } from "../recognitionLayout.constants";
import { useCardCorner } from "../useCardCorner";
import { WorkArtifact } from "./WorkArtifact";
import type { Input } from "../PeerContributionRecognition.schema";
import type { ReactNode } from "react";

type Props = Pick<Input["contributions"][number], "id" | "artifact"> & {
  isChosen: boolean;
  /** The left edge of the card. */
  x: number;
  accent: string;
  line: { stroke: string; strokeWidth: number };
};

/** The card with a drawing of what kind of work it is. */
export function WorkCard({
  id,
  artifact,
  isChosen,
  x,
  accent,
  line,
}: Readonly<Props>): ReactNode {
  const { surface } = GraphicThemeHooks.useGraphicTokens().color;
  const getCorner = useCardCorner();
  return (
    <>
      <g data-work={id}>
        <SteadyRect
          data-focused-object={isChosen ? id : undefined}
          x={x}
          y={CARD.top}
          width={CARD.width}
          height={CARD.height}
          rx={getCorner(artifact)}
          fill={surface}
          {...line}
        />
      </g>
      <WorkArtifact {...{ artifact, x, accent }} />
    </>
  );
}
