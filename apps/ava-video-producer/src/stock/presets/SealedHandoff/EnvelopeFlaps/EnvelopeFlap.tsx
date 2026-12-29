import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { useEnvelopeLineWidth } from "../useEnvelopeLineWidth";
import type { ReactNode } from "react";

type Props = { path: string; fill: string; stroke: string };

/** One flap. Its corners are round, so no tip sticks out of the envelope. */
export function EnvelopeFlap({
  path,
  fill,
  stroke,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useEnvelopeLineWidth();
  return (
    <SteadyShape
      shape={{ kind: "path", d: path }}
      profile={tokens.sketch.shape}
      strokeLinejoin="round"
      {...{ fill, stroke, strokeWidth }}
    />
  );
}
