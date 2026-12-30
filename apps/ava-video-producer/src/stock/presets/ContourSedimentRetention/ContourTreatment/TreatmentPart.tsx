import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { useSedimentStrokes } from "../useSedimentStrokes";
import type { ReactNode } from "react";

type Props = { d: string; fill: string; stroke: string };

/** One closed piece of a treatment: a light wash inside a firm outline. */
export function TreatmentPart({ d, fill, stroke }: Readonly<Props>): ReactNode {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const strokes = useSedimentStrokes();
  return (
    <>
      <path d={d} fill={fill} fillOpacity={scales.wash(atomic.opacity["35"])} />
      <SteadyShape
        shape={{ kind: "path", d }}
        profile={tokens.sketch.shape}
        stroke={stroke}
        strokeWidth={strokes.treatment}
        strokeLinejoin="round"
      />
    </>
  );
}
