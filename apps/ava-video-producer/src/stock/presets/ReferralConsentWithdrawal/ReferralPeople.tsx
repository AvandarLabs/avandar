import { PersonGlyph } from "../../primitives/PersonGlyph/PersonGlyph";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { getReferralHandsFromInputAndFrame } from "./getReferralHandsFromInputAndFrame";
import type { ReactNode } from "react";

type Props = { accent: string } & ReturnType<
  typeof getReferralHandsFromInputAndFrame
>;
/**
 * The participant and the worker, each without the resting arms that their
 * working hands replace.
 */
export function ReferralPeople({
  accent,
  isTurningSlip,
  numHandledContacts,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  // The worker takes the next contact on the frame they let go of the last.
  const workingArms =
    numHandledContacts > 1
      ? "both"
      : numHandledContacts === 1
        ? "right"
        : undefined;
  return (
    <>
      <PersonGlyph
        x={200}
        y={150}
        color={accent}
        omittedArms={isTurningSlip ? "right" : undefined}
      />
      <PersonGlyph
        x={760}
        y={150}
        role="worker"
        color={tokens.color.accentAlt}
        omittedArms={workingArms}
      />
    </>
  );
}
