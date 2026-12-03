import { Text } from "../../../graphics-common/Text";
import { getFitFromSlot } from "../../../textFit/getFitFromSlot";
import { CENTER } from "../RadialNetwork.constants";
import type { HubLabelsData } from "./RadialHub.types";
import type { ReactNode } from "react";

type Props = HubLabelsData;

/** Renders the hub labels layer for RadialHub. */
export function HubLabels(options: Readonly<Props>): ReactNode {
  return (
    <>
      <circle
        cx={CENTER.x}
        cy={CENTER.y}
        r={options.style.hubGlowRadius}
        fill={options.accent}
        fillOpacity={options.shapes.wash(options.style.hubGlowAlpha)}
      />
      <Text
        fit={getFitFromSlot(options.textSlots[options.textSlots.length - 3])}
        role="title"
        x={options.textSlots[options.textSlots.length - 3].x}
        y={options.textSlots[options.textSlots.length - 3].y}
        anchor="middle"
      >
        {options.input.hub.label}
      </Text>
      <Text
        fit={getFitFromSlot(options.textSlots[options.textSlots.length - 2])}
        role="detail"
        x={options.textSlots[options.textSlots.length - 2].x}
        y={options.textSlots[options.textSlots.length - 2].y}
        anchor="middle"
      >
        {options.input.hub.detail}
      </Text>
    </>
  );
}
