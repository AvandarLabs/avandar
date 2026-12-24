import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { DuplicateRoleLabel } from "./getDuplicateRoleLabelFromCard";
import type { ReactNode } from "react";

type Props = {
  label: DuplicateRoleLabel;
  accent: string;
  opacity: number;
};

/**
 * What the outcome makes of one record, under its card. It is measured before
 * it shows.
 */
export function DuplicateCandidateRole({
  label: { role, ...label },
  accent,
  opacity,
}: Readonly<Props>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const isMeasuring = useTextFitCollector() !== undefined;
  const paint = role === "retained" ? accent : color.textMuted;
  return opacity > 0 || isMeasuring ? (
    <g opacity={opacity}>
      <SteadyShape
        shape={{ kind: "path", d: `M${label.x} ${label.y - 16}v4` }}
        profile={sketch.shape}
        stroke={paint}
      />
      <LabelInRoom {...label} color={paint} />
    </g>
  ) : undefined;
}
