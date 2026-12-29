import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CREDIT } from "../fundingStage.constants";
import type { FundingLook } from "../fundingLook/useFundingLook";
import type { ReactNode } from "react";

type Props = { look: FundingLook };

/** The body of one credit, which hides whatever it passes. */
export function DonorTokenOutline({ look }: Readonly<Props>): ReactNode {
  const { shape: profile } = GraphicThemeHooks.useGraphicTokens().sketch;
  return (
    <SteadyShape
      shape={{ kind: "circle", cx: 0, cy: 0, r: CREDIT.radius }}
      profile={profile}
      fill={look.surface}
      stroke={look.accent}
      strokeWidth={look.lines.credit}
    />
  );
}
