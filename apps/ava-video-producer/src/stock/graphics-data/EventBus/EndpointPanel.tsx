import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { BusBox } from "./BusBox";
import type { ReactNode } from "react";

type Props = Readonly<{
  box: Readonly<{ x: number; y: number; width: number; height: number }>;
  children: ReactNode;
}>;

/**
 * The themed panel behind one endpoint. It is drawn here and not as a `Panel`
 * because a hand-drawn outline has to stay on its box, clear of the bus
 * and of the events on their way to it.
 */
export function EndpointPanel({ box, children }: Props): ReactNode {
  const panel = GraphicThemeHooks.useGraphicProps({ name: "Panel", props: {} });
  const filter = GraphicThemeHooks.useGraphicFilter(
    "components.Panel.elevation",
  );
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <g filter={filter}>
      <BusBox
        {...box}
        rx={scales.corner(panel.radius)}
        fill={panel.fill}
        stroke={panel.stroke}
        strokeWidth={scales.stroke(panel.strokeWidth)}
      />
      {children}
    </g>
  );
}
