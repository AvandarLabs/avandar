import { getArmPathFromShoulder } from "../../../primitives/PersonGlyph/getArmPathFromShoulder";
import { PersonGlyph } from "../../../primitives/PersonGlyph/PersonGlyph";
import { SketchedShape } from "../../../primitives/SketchedShape";
import type { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { getTeamMarkerPoseFromInputAndFrame } from "../getTeamMarkerPoseFromInputAndFrame";
import type { ReactNode } from "react";

type Props = {
  accent: string;
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
  scales: ReturnType<typeof GraphicThemeHooks.useGraphicShapeScales>;
  bodyX: number;
  bodyY: number;
  teamHandX:
    | ReturnType<typeof getTeamMarkerPoseFromInputAndFrame>["x"]
    | number;
  teamHandY:
    | ReturnType<typeof getTeamMarkerPoseFromInputAndFrame>["y"]
    | number;
};
/** The size the representative is drawn at. */
const SIZE = 36;
/** Shows the team representative handling its moving token. */
export function CoordinationTokenHandler({
  accent,
  tokens,
  scales,
  bodyX,
  bodyY,
  teamHandX,
  teamHandY,
}: Readonly<Props>): ReactNode {
  // Under the token, so that the forearm comes up to it from below.
  const upperArm = getArmPathFromShoulder({
    shoulder: { x: bodyX, y: bodyY },
    hand: { x: bodyX - 12, y: teamHandY + 12 },
    size: SIZE,
    side: "left",
  });
  return (
    <>
      <PersonGlyph
        x={bodyX}
        y={bodyY}
        size={SIZE}
        color={accent}
        role="worker"
        omittedArms="left"
      />
      <SketchedShape
        shape={{ kind: "path", d: `${upperArm} L${teamHandX} ${teamHandY}` }}
        profile={tokens.sketch.shape}
        data-team-arm
        fill="none"
        stroke={accent}
        strokeWidth={scales.stroke(tokens.stroke.emphasis)}
      />
      <circle
        data-team-hand
        cx={teamHandX}
        cy={teamHandY}
        r={3}
        fill={accent}
      />
    </>
  );
}
