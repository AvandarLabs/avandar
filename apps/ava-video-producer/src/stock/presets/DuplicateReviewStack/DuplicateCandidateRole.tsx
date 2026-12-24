import { LabelInRoom } from "../../primitives/LabelInRoom/LabelInRoom";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { UncoveredPart } from "./UncoveredPart";
import type { DuplicateBox } from "./getDuplicateCardsFromProgress";
import type { DuplicateRoleLabel } from "./getDuplicateRoleLabelFromCard";
import type { DuplicateReview } from "./useDuplicateReview";
import type { ReactNode } from "react";

type Props = {
  id: string;
  label: DuplicateRoleLabel;
  review: DuplicateReview;
  /** Everything that is painted in front of it. */
  covers: readonly DuplicateBox[];
};

/** What the outcome makes of one record, under its card. */
export function DuplicateCandidateRole({
  id,
  label: { role, ...label },
  review: { accent, radius, decided },
  covers,
}: Readonly<Props>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const isMeasuring = useTextFitCollector() !== undefined;
  const { x, y, width, bottom } = label;
  const paint = role === "retained" ? accent : color.textMuted;
  return decided > 0 || isMeasuring ? (
    <g opacity={decided}>
      <UncoveredPart
        id={id}
        bounds={{ x, y: y - 16, width, height: bottom - y + 16 }}
        covers={covers}
        radius={radius}
      >
        <SteadyShape
          shape={{ kind: "path", d: `M${x} ${y - 16}v4` }}
          profile={sketch.shape}
          stroke={paint}
        />
        <LabelInRoom {...label} color={paint} />
      </UncoveredPart>
    </g>
  ) : undefined;
}
