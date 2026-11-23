import { Text } from "../../graphics-common/Text";
import {
  getTerminalResponseSlot,
  getTerminalResponseRectangle,
} from "../../presets/TerminalType/getTerminalTypeTextSlots";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { RESPONSE_AT, RESPONSE_SIZE } from "./TerminalType.constants";
import type { Props as TerminalProps } from "./TerminalType.types";
import type { ReactNode } from "react";

type Props = {
  input: TerminalProps["input"];
  frame: TerminalProps["frame"];
  accent: TerminalProps["accent"];
  atomic: ReturnType<typeof GraphicThemeHooks.useGraphicTheme>["atomic"];
  corner: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>["corner"];
  shapes: ReturnType<typeof GraphicThemeHooks.useGraphicShapeScales>;
  motion: ReturnType<typeof GraphicThemeHooks.useGraphicMotion>;
};

/** Renders the terminal response layer for TerminalType. */
export function TerminalResponse(props: Readonly<Props>): ReactNode {
  const slot = getTerminalResponseSlot({
    text: props.input.response,
    theme: GraphicThemeHooks.useGraphicTheme(),
  });
  return (
    <g
      opacity={props.motion.ramp(props.frame, RESPONSE_AT, props.motion.sheet)}
    >
      <rect
        {...getTerminalResponseRectangle()}
        rx={props.shapes.corner(props.corner.cell)}
        fill={props.accent}
        fillOpacity={props.shapes.wash(props.atomic.opacity["6"])}
      />
      <Text
        slotContext={slot}
        role="field"
        x={slot.x}
        y={slot.y}
        size={RESPONSE_SIZE}
        fill={props.accent}
      >
        {props.input.response}
      </Text>
    </g>
  );
}
