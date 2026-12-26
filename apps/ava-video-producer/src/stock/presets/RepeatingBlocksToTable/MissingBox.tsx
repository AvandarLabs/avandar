import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { useQuietLineColor } from "../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { ValueBox } from "./layout.types";
import type { ReactNode } from "react";

type Props = {
  box: ValueBox;
  accent: string;
  /** What it lies on. */
  on: "ground" | "surface";
  [data: `data-${string}`]: string;
};

/** The dashed box around the words for something a section does not say. */
export function MissingBox({
  box: { x, top, bottom, width },
  accent,
  on,
  ...data
}: Readonly<Props>): ReactNode {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const strokeWidth = useCappedStroke("hairline");
  const stroke = useQuietLineColor({ accent, on });
  return (
    <SteadyRect
      {...data}
      {...{ x, y: top, width, height: bottom - top, stroke, strokeWidth }}
      rx={scales.corner(5)}
      fill="none"
      strokeDasharray={atomic.dash.tight.join(" ")}
    />
  );
}
