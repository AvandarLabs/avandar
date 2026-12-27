import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../primitives/useCappedStroke";
import { useQuietLineColor } from "../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { BOX_PAD } from "./observationLayout/observationLayout.constants";
import type {
  ObservationLayout,
  Room,
} from "./observationLayout/observationLayout.types";
import type { ReactNode } from "react";

type Props = {
  /** The room of the cell's words. */
  room: Room;
  layout: ObservationLayout;
  accent: string;
  /** What it lies on. */
  on: "ground" | "surface";
  [data: `data-${string}`]: string;
};

/** Between the word and the top and bottom of its box. */
const BOX_RISE = 4;

/** The dashed box around the word for a value that is missing. */
export function MissingBox({
  room: { x, top, bottom },
  layout: { type, missingWidth },
  accent,
  on,
  ...data
}: Readonly<Props>): ReactNode {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const strokeWidth = useCappedStroke("hairline");
  const stroke = useQuietLineColor({ accent, on });
  const height = type.data + 2 * BOX_RISE;
  return (
    <SteadyRect
      {...data}
      {...{ x, stroke, strokeWidth, height }}
      y={(top + bottom - height) / 2}
      width={missingWidth + 2 * BOX_PAD}
      rx={scales.corner(5)}
      fill="none"
      strokeDasharray={atomic.dash.tight.join(" ")}
    />
  );
}
