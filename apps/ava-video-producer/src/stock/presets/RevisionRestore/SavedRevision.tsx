import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getCardOpacityFromMotion } from "./getRestoreMomentFromMotion";
import { getSavedCardFrame } from "./revisionLayoutHelpers";
import { SavedRevisionLabel } from "./SavedRevisionLabel";
import { SavedRevisionLines } from "./SavedRevisionLines";
import type { Input } from "./RevisionRestore.schema";
import type { ReactNode } from "react";

type Props = {
  revision: Input["revisions"][number];
  index: number;
  frame: number;
  selected: boolean;
  showLabel: boolean;
  accent: string;
};
/** A retained historical impression never moves when a copy is restored. */
export function SavedRevision(props: Readonly<Props>): ReactNode {
  const { revision, index, frame, selected, showLabel, accent } = props;
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const motion = GraphicThemeHooks.useGraphicMotion();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const strokeWidth = scales.stroke(
    selected ? tokens.stroke.default : tokens.stroke.hairline,
  );
  const container = {
    ...getSavedCardFrame({ index, scales }),
    stroke: strokeWidth / 2,
  };
  return (
    <g opacity={getCardOpacityFromMotion({ motion, frame, index })}>
      <SteadyRect
        data-history-id={revision.id}
        x={container.left}
        y={container.top}
        width={container.width}
        height={container.height}
        rx={container.radius}
        fill={tokens.color.surface}
        stroke={selected ? accent : tokens.color.line}
        strokeWidth={strokeWidth}
      />
      {showLabel ? (
        <SavedRevisionLabel
          text={revision.label}
          index={index}
          color={selected ? accent : tokens.color.text}
          container={container}
        />
      ) : undefined}
      <SavedRevisionLines
        content={revision.content}
        index={index}
        container={container}
      />
    </g>
  );
}
