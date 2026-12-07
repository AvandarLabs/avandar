import { Motion } from "../../../motion";
import { StockRect } from "../../primitives/StockRect";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import {
  COMPARTMENT_HALF_STROKE,
  PARENT_COMPARTMENT_SETTLED_HEIGHT,
  PARENT_COMPARTMENT_TOP,
} from "./DrillCompartmentGeometry.constants";
import { DrillLiteralLabel } from "./DrillLiteralLabel";
import type { ReactNode } from "react";

type Props = {
  group: string;
  index: number;
  isSelected: boolean;
  retainContext: boolean;
  progress: number;
  accent: string;
};
/** A parent group's corner before the corner style scales it. */
const GROUP_CORNER = 6;
function useDrillParentCompartmentPresentation({
  index,
  isSelected,
  retainContext,
  progress,
  accent,
}: Readonly<Props>) {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  // The group label stays in the settled strip as the backdrop shrinks.
  const container = {
    left: 44 + index * 292,
    top: PARENT_COMPARTMENT_TOP,
    width: 284,
    height: PARENT_COMPARTMENT_SETTLED_HEIGHT,
    radius: scales.corner(GROUP_CORNER),
    stroke: COMPARTMENT_HALF_STROKE,
  };
  const opacity = isSelected
    ? 1
    : Motion.mix({
        t: progress,
        from: 1,
        to: retainContext ? atomic.opacity["45"] : 0,
      });
  return {
    container,
    opacity,
    fill: tokens.color.surface,
    stroke: isSelected ? accent : tokens.color.line,
  };
}

/** Parent groups shrink into a context strip without changing membership. */
export function DrillParentCompartment(props: Readonly<Props>): ReactNode {
  const { group, index, isSelected, retainContext, progress } = props;
  const { container, opacity, fill, stroke } =
    useDrillParentCompartmentPresentation(props);
  if (!retainContext && !isSelected && progress === 1) {
    return undefined;
  }
  return (
    <g
      opacity={opacity}
      data-parent-context={retainContext && progress === 1 ? group : undefined}
    >
      <StockRect
        data-parent-group={group}
        x={container.left}
        y={container.top}
        width={container.width}
        height={Motion.mix({
          t: progress,
          from: 390,
          to: container.height,
        })}
        rx={container.radius}
        fill={fill}
        stroke={stroke}
      />
      <DrillLiteralLabel
        value={group}
        x={container.left + 12}
        y={196}
        width={container.width - 12}
        slotId={`parentGroups.${index}.label`}
        fieldPath={["records"]}
        container={container}
      />
    </g>
  );
}
