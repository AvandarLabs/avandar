import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { SpecimenCheckedLabel } from "./SpecimenCheckedLabel";
import type { ReactNode } from "react";

type Props = {
  slotPrefix: string;
  volume: number;
  showIdentity: boolean;
};

/** Fixed tube-specific label bands preserve all authored labels and IDs. */
export function AliquotTubeLabels({
  slotPrefix,
  volume,
  showIdentity,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return (
    <g>
      <SpecimenCheckedLabel
        slotId={`${slotPrefix}.volume`}
        text={volume.toFixed(1)}
      />
      <SpecimenCheckedLabel slotId={`${slotPrefix}.label`} />
      {showIdentity ? (
        <SpecimenCheckedLabel
          slotId={`${slotPrefix}.id`}
          color={tokens.color.accentAlt}
        />
      ) : undefined}
    </g>
  );
}
