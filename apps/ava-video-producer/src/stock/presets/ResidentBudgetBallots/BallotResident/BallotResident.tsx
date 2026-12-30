import { PersonGlyph } from "../../../primitives/PersonGlyph/PersonGlyph";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { RESIDENT_ROW } from "../ballotScene/ballotScene.constants";
import { PrivacyScreen } from "./PrivacyScreen";
import { ResidentPaper } from "./ResidentPaper";
import type { ResidentPose } from "../ballotScene/getResidentPose";
import type { ReactNode } from "react";

type Props = {
  pose: ResidentPose;
  /** The resident's place in the row, and all that is known of them. */
  index: number;
  /** Clip that ends at the edge the paper drops behind. */
  mouthClipId: string;
};

/**
 * A resident marks a paper behind a screen and casts it. Every paper looks the
 * same and carries no ballot ID or choice, on screen or in the markup.
 */
export function BallotResident({
  pose,
  index,
  mouthClipId,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const { x, paper, screenOpacity } = pose;
  return (
    <g data-resident={index}>
      <PersonGlyph
        x={x + RESIDENT_ROW.personOffset.x}
        y={RESIDENT_ROW.top + RESIDENT_ROW.personOffset.y}
        size={RESIDENT_ROW.personSize}
        color={tokens.color.textMuted}
        omittedArms={paper && pose.isHolding ? "right" : undefined}
      />
      {paper ? (
        <ResidentPaper
          pose={pose}
          corner={paper}
          index={index}
          mouthClipId={mouthClipId}
        />
      ) : undefined}
      {screenOpacity > 0 ? (
        <PrivacyScreen index={index} paperX={x} opacity={screenOpacity} />
      ) : undefined}
    </g>
  );
}
