import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CoordinationKey } from "../CoordinationKey";
import { getCoordinationLegendKeyFit } from "../coordinationTextFitHelpers";
import type { Input } from "../CommunityCoordinationTable.schema";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
  index: number;
};

/** Renders the team's number in its legend marker. */
export function CoordinationTeamCopyTeamLegendKey({
  input,
  tokens,
  index,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const rowY = 130 + 100 * index;
  return (
    <CoordinationKey
      text={String(index + 1)}
      x={642}
      y={rowY}
      dataAttribute="team-legend-key"
      fill={tokens.color.text}
      fit={getCoordinationLegendKeyFit({ theme, input, index, rowY })}
    />
  );
}
