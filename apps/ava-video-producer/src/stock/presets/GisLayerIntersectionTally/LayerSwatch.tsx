import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { useSheetStyle } from "./useSheetStyle";
import type { ReactNode } from "react";

type Props = { index: number; y: number };

/** A piece of a layer's line, as the map draws it. */
export function LayerSwatch({ index, y }: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const style = useSheetStyle(index);
  return (
    <g data-layer-swatch={index}>
      <SteadyShape
        shape={{ kind: "line", x1: 40, y1: y, x2: 68, y2: y }}
        profile={sketch.shape}
        {...style}
      />
    </g>
  );
}
