import { FittedLabel } from "../../primitives/RoomyLabel/FittedLabel";
import { useCopyFill } from "../../primitives/RoomyLabel/useCardInk";
import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { TOOL } from "./installPlaces";
import type { Input } from "./PluginCapabilityInstall.schema";
import type { ReactNode } from "react";

type Props = { input: Input; y: number; accent: string };

/** The one tool, with its name and what it does. */
export function UtilityModule({
  input: { utility },
  y,
  accent,
}: Readonly<Props>): ReactNode {
  const { corner } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const strokeWidth = useCappedStroke("hairline");
  // The edge of its place must not show through it on the way in.
  const fill = useCopyFill();
  const words = { x: TOOL.x + 14, width: 352, card: "copy" } as const;
  return (
    <g data-utility-body="">
      <SteadyRect
        {...{ x: TOOL.x, y, width: TOOL.width, height: TOOL.height }}
        {...{ fill, strokeWidth }}
        rx={scales.corner(corner.label)}
        stroke={accent}
      />
      <FittedLabel
        {...words}
        text={utility.label}
        fieldPath={["utility", "label"]}
        step="xs"
        {...{ y: y + 21, bottom: y + 55, maxLines: 3 }}
      />
      <FittedLabel
        {...words}
        text={utility.operationLabel}
        fieldPath={["utility", "operationLabel"]}
        step="3xs"
        {...{ y: y + 69, bottom: y + 88, maxLines: 2 }}
      />
    </g>
  );
}
