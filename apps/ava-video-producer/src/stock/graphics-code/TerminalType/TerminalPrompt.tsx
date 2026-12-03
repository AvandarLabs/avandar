import { Text } from "../../graphics-common/Text";
import { getTerminalPromptLayout } from "../../presets/TerminalType/getTerminalPromptLayout";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { STEPS_AT, PROMPT_SIZE, CARET_CORNER } from "./TerminalType.constants";
import type { Motion } from "../../../motion";
import type { Props as TerminalProps } from "./TerminalType.types";
import type { ReactNode } from "react";

type Props = {
  input: TerminalProps["input"];
  frame: TerminalProps["frame"];
  accent: TerminalProps["accent"];
  shapes: ReturnType<typeof GraphicThemeHooks.useGraphicShapeScales>;
  motion: ReturnType<typeof GraphicThemeHooks.useGraphicMotion>;
  command: ReturnType<typeof Motion.typed>;
};

/** Renders the terminal prompt layer for TerminalType. */
export function TerminalPrompt(props: Readonly<Props>): ReactNode {
  const layout = getTerminalPromptLayout({
    input: props.input,
    theme: GraphicThemeHooks.useGraphicTheme(),
    visibleLength: props.command.length,
  });
  return (
    <>
      <Text
        slotContext={layout.symbol}
        role="field"
        x={layout.symbol.x}
        y={layout.symbol.y}
        size={PROMPT_SIZE}
        fill={props.accent}
      >
        $
      </Text>
      <Text
        slotContext={layout.command}
        role="field"
        x={layout.command.x}
        y={layout.command.y}
        size={PROMPT_SIZE}
      >
        {layout.command.text}
      </Text>
      {props.input.showCaret &&
      props.motion.caretOn(props.frame) &&
      props.frame < STEPS_AT ? (
        <rect
          x={layout.caret.x}
          y={layout.caret.y}
          width={layout.caret.width}
          height={layout.caret.height}
          rx={props.shapes.corner(CARET_CORNER)}
          fill={props.accent}
        />
      ) : null}
    </>
  );
}
