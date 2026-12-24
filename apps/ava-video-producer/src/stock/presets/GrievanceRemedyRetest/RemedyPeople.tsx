import { PersonGlyph } from "../../primitives/PersonGlyph/PersonGlyph";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { getRemedyHandsFromInputAndFrame } from "./getRemedyHandsFromInputAndFrame";
import type { Input } from "./GrievanceRemedyRetest.schema";
import type { ReactNode } from "react";

type Props = { frame: number; input: Input; accent: string };
/**
 * The participant and the worker, each without the resting arm that a working
 * hand replaces.
 */
export function RemedyPeople({
  frame,
  input,
  accent,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const { isInitialTest, isRetest, isPlacingComplaint, isRepairing } =
    getRemedyHandsFromInputAndFrame({ input, frame });
  const isParticipantReaching = isInitialTest || isRetest || isPlacingComplaint;
  return (
    <>
      <PersonGlyph
        x={200}
        y={310}
        color={accent}
        omittedArms={isParticipantReaching ? "right" : undefined}
      />
      <PersonGlyph
        x={760}
        y={310}
        color={tokens.color.accentAlt}
        role="worker"
        omittedArms={isRepairing ? "left" : undefined}
      />
    </>
  );
}
