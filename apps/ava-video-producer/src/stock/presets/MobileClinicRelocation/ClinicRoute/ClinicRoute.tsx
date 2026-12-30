import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { useClinicLine } from "../useClinicLine";
import type { ClinicLayout } from "../getClinicLayoutFromInput";
import type { ReactNode } from "react";

type Props = { sites: ClinicLayout["sites"] };

/**
 * The road's width. It is a surface and no line, so it stays as wide as the
 * pins whatever line weight a theme names.
 */
const ROAD_WIDTH = 18;

/** The road between both sites, under their pins and the clinic. */
export function ClinicRoute({
  sites: [start, end],
}: Readonly<Props>): ReactNode {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const laneLine = useClinicLine("lane");
  const road = {
    shape: {
      kind: "path",
      d: `M${start.x} ${start.y} L${end.x} ${end.y}`,
    },
    profile: tokens.sketch.shape,
  } as const;
  return (
    <g data-road="route">
      <SteadyShape
        {...road}
        stroke={tokens.color.line}
        strokeWidth={ROAD_WIDTH}
        strokeLinecap="round"
      />
      <SteadyShape
        {...road}
        stroke={tokens.color.inactive}
        strokeWidth={laneLine}
        strokeDasharray={atomic.dash.connector.join(" ")}
      />
    </g>
  );
}
