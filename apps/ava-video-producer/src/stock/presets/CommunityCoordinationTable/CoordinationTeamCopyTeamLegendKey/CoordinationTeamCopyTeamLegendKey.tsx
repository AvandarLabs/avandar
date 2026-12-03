import { CoordinationCheckedKey } from "../CoordinationCheckedKey";
import type { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ReactNode } from "react";

type Props = {
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
  index: number;
};

/** Renders the team legend key with authored geometry. */
export function CoordinationTeamCopyTeamLegendKey({
  tokens,
  index,
}: Readonly<Props>): ReactNode {
  return (
    <CoordinationCheckedKey
      slotId={`teams.${index}.legendKey`}
      dataAttribute="team-legend-key"
      fill={tokens.color.text}
    />
  );
}
