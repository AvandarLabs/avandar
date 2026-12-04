import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CoordinationKey } from "../CoordinationKey";
import { getCoordinationOrdinalFit } from "../coordinationTextFitHelpers";
import type { Input } from "../CommunityCoordinationTable.schema";
import type { getTeamMarkerPoseFromInputAndFrame } from "../getTeamMarkerPoseFromInputAndFrame";
import type { ReactNode } from "react";

type Props = {
  input: Input;
  index: number;
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
  x: ReturnType<typeof getTeamMarkerPoseFromInputAndFrame>["x"];
  y: ReturnType<typeof getTeamMarkerPoseFromInputAndFrame>["y"];
};
/** Labels the physical token with its stable team number. */
export function CoordinationTeamOrdinal({
  input,
  index,
  tokens,
  x,
  y,
}: Readonly<Props>): ReactNode {
  const theme = GraphicThemeHooks.useGraphicTheme();
  return (
    <CoordinationKey
      text={String(index + 1)}
      x={x}
      y={y + 3}
      dataAttribute="team-key"
      fill={tokens.color.text}
      fit={getCoordinationOrdinalFit({ theme, input, index, x, y })}
    />
  );
}
