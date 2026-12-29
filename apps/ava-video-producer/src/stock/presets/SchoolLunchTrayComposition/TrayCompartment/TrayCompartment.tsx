import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { EmptySlot } from "../EmptySlot/EmptySlot";
import { useSlotOutline } from "../EmptySlot/useSlotOutline";
import { LUNCH_PLACES } from "../lunchPlaces.constants";
import { CompartmentLabel } from "./CompartmentLabel";
import { ServedFood } from "./ServedFood";
import type { Input } from "../SchoolLunchTrayComposition.schema";
import type { Serving } from "../useLunchState";
import type { ReactNode } from "react";

type Props = {
  accent: string;
  component: Input["plannedComponents"][number];
  index: number;
  learnerIndex: number;
  /** Whether this component is on the tray in the end. */
  isServed: boolean;
  isMissingShown: boolean;
  serving: Serving;
  showNames: boolean;
  trayOffset: { x: number; y: number };
};

const { slot, well } = LUNCH_PLACES;

/** A slot of a tray, the food that comes into it, and its name or number. */
export function TrayCompartment({
  accent,
  component,
  index,
  learnerIndex,
  isServed,
  isMissingShown,
  serving,
  showNames,
  trayOffset,
}: Readonly<Props>): ReactNode {
  const { corner } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const isMissing = isMissingShown && !isServed;
  const { strokeWidth } = useSlotOutline({ accent, isMissing });
  const box = {
    left: slot.left,
    top: 0,
    width: slot.width,
    height: slot.height,
    radius: scales.corner(corner.cell),
    stroke: strokeWidth / 2,
  };
  const top = index * slot.step;
  return (
    <g transform={`translate(0 ${top})`} data-compartment={component.id}>
      <g data-missing-slot={isMissing ? "true" : undefined}>
        <EmptySlot
          {...{ accent, box, isMissing }}
          well={isServed && serving.hasLanded ? undefined : well}
        />
      </g>
      <CompartmentLabel
        {...{ component, index, learnerIndex, showNames }}
        canvasOffset={{ x: trayOffset.x, y: trayOffset.y + top }}
        localContainer={box}
      />
      {isServed ? (
        <ServedFood {...{ accent, component, serving }} />
      ) : undefined}
    </g>
  );
}
