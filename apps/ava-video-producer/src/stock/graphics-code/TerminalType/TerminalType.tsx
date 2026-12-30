import { Motion } from "../../../motion";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { useMeasuredCodeWindowTitle } from "../CodeFocus/useMeasuredCodeWindowTitle";
import { CodeWindow } from "../CodeWindow";
import { TerminalHeading } from "./TerminalHeading";
import { TerminalPrompt } from "./TerminalPrompt";
import { TerminalResponse } from "./TerminalResponse";
import { TerminalStep } from "./TerminalStep";
import { TYPING_AT, STEPS_AT, STEP_INTERVAL } from "./TerminalType.constants";
import type { Props } from "./TerminalType.types";
import type { ReactNode } from "react";

function useTerminalDrawing({ input, frame, accent }: Readonly<Props>) {
  const { atomic } = GraphicThemeHooks.useGraphicTheme();
  const { corner } = GraphicThemeHooks.useGraphicTokens();
  const shapes = GraphicThemeHooks.useGraphicShapeScales();
  const motion = GraphicThemeHooks.useGraphicMotion();
  return {
    input,
    frame,
    accent,
    shapes,
    motion,
    command: Motion.typed({
      frame,
      at: TYPING_AT,
      text: input.command,
      cps: motion.typing.rate,
    }),
    terminalX: 130,
    atomic,
    corner,
  };
}

/** Renders the authored terminal study for StockGraphic at a given frame. */
export function TerminalType(props: Readonly<Props>): ReactNode {
  const { input, frame, accent } = props;
  const drawing = useTerminalDrawing(props);
  const titleSlot = useMeasuredCodeWindowTitle("terminal-type", input.title);
  const body = (
    <>
      <TerminalPrompt {...drawing} />
      {input.steps.map((step, stepIndex) => {
        return (
          <TerminalStep
            key={STEPS_AT + stepIndex * STEP_INTERVAL}
            {...{
              frame,
              accent,
              step: { ...step, at: STEPS_AT + stepIndex * STEP_INTERVAL },
              stepIndex,
            }}
          />
        );
      })}
      <TerminalResponse {...drawing} />
    </>
  );
  return (
    <g>
      <TerminalHeading />
      {titleSlot ? (
        <CodeWindow title={input.title} titleSlot={titleSlot}>
          {body}
        </CodeWindow>
      ) : (
        body
      )}
    </g>
  );
}
