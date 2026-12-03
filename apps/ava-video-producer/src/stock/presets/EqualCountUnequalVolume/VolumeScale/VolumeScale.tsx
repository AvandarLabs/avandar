import { SketchedShape } from "../../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { VolumeCheckedText } from "../VolumeCheckedText";
import { CountGuide } from "./CountGuide";
import { type Props as SharedProps } from "./VolumeScaleShared.types";
import type { ReactNode } from "react";

type Props = SharedProps & { groupIndex: number };

/** Identical byte ruler and optional persistent count guide. */
export function VolumeScale({
  input,
  group,
  groupIndex,
  y,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return (
    <g>
      <SketchedShape
        shape={{ kind: "path", d: `M440 ${y + 27} V${y + 160} H900` }}
        profile={tokens.sketch.shape}
        stroke={tokens.color.line}
        fill="none"
      />
      <g>
        <VolumeCheckedText slotId={`groups.${groupIndex}.scaleMin`} />
        <VolumeCheckedText slotId={`groups.${groupIndex}.scaleMax`} />
      </g>
      {input.showCountGuides ? (
        <CountGuide group={group} y={y} accent={accent} />
      ) : null}
    </g>
  );
}
