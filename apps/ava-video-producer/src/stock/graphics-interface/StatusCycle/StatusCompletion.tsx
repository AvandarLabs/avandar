import { Check } from "../../graphics-common/Check";
import type { Drawing } from "./StatusCycle.types";
import type { ReactNode } from "react";

type Props = Drawing;

/** Renders the status completion layer for StatusCycle. */
export function StatusCompletion(props: Readonly<Props>): ReactNode {
  const glyph = props.isSuccess ? (
    <Check x={267} y={281} size={30} color={props.accent} />
  ) : (
    <circle cx={267} cy={281} r={7} fill={props.color.inactive} />
  );
  return props.isTerminal ? (
    <g
      role="img"
      aria-label={
        props.isSuccess ? "Task outcome: success" : "Task outcome: neutral"
      }
    >
      {glyph}
    </g>
  ) : (
    glyph
  );
}
