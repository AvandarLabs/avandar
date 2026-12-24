import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ComponentProps, ReactNode } from "react";

type Props = Omit<
  ComponentProps<typeof SteadyShape>,
  "profile" | "stroke" | "strokeWidth"
> & { accent: string };

/** One line of the participant's body, or the outline of their head. */
export function ParticipantLimb({
  accent,
  ...limb
}: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("emphasis");
  return (
    <SteadyShape
      {...limb}
      profile={sketch.shape}
      fill="none"
      stroke={accent}
      strokeWidth={strokeWidth}
      strokeLinecap="round"
      strokeLinejoin="round"
    />
  );
}
