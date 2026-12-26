import { VIDEO_FONT_REGISTRY } from "../../../videoTheme/videoFontRegistry/VideoFonts";
import { Text } from "../../graphics-common/Text";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { useCodeWindowBodyBounds } from "../CodeFocus/useCodeWindowBodyBounds";
import { STEPS_AT, PROMPT_SIZE, CARET_CORNER } from "./TerminalType.constants";
import { useTerminalCommandPaint } from "./useTerminalCommandPaint";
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
  terminalX: number;
};

function usePromptFit(bounds: ReturnType<typeof useCodeWindowBodyBounds>) {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.field;
  return VIDEO_FONT_REGISTRY[role.fontId].source === "curated"
    ? { slotId: "prompt.symbol", fieldPath: ["command"], bounds }
    : undefined;
}

/** Renders the terminal prompt layer for TerminalType. */
export function TerminalPrompt(props: Readonly<Props>): ReactNode {
  const bounds = useCodeWindowBodyBounds();
  const promptFit = usePromptFit(bounds);
  const command = useTerminalCommandPaint({ ...props, bounds });
  return (
    <>
      <Text
        role="field"
        x={101}
        y={211}
        size={PROMPT_SIZE}
        fill={props.accent}
        fit={promptFit}
      >
        $
      </Text>
      {command ? (
        <Text
          role="field"
          x={props.terminalX}
          y={211}
          size={PROMPT_SIZE}
          fit={{ skip: true, slotId: "command" }}
        >
          {command.text}
        </Text>
      ) : null}
      {command &&
      props.input.showCaret &&
      props.motion.caretOn(props.frame) &&
      props.frame < STEPS_AT ? (
        <rect
          x={props.terminalX + command.advance + 4}
          y={192}
          width={10}
          height={23}
          rx={props.shapes.corner(CARET_CORNER)}
          fill={props.accent}
        />
      ) : null}
    </>
  );
}
