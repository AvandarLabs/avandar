import { useVideoMotion } from "../../../videoTheme/useVideoMotion";
import { useVideoProps } from "../../../videoTheme/videoThemeHelpers";
import { CONTINUITY_STAGE } from "../../continuityStage";
import { getSignalLength } from "../../OverlayMotion/getSignalLength/getSignalLength";
import {
  getLineLength,
  getLineUntil,
} from "./lineLengthHelpers/lineLengthHelpers";
import css from "./SignalLine.module.css";
import { SignalStroke } from "./SignalStroke";
import { useSignalLine } from "./useSignalLine";
import { useSignalPen } from "./useSignalPen";
import type { ContinuityAnchor } from "../../continuitySchema/continuitySchema";
import type { ReactNode } from "react";

type Props = {
  /** The marked control. */
  source: ContinuityAnchor;
  /** The card of the picture the signal goes to. */
  card: ContinuityAnchor;
  /** The port on that card, and the frames of the way to it. */
  connector: Readonly<{ to: ContinuityAnchor; at: number; by: number }>;
  frame: number;
  opacity: number;
  accent: string;
};

/**
 * The dashed line of a signal, which grows from the marked control to the port
 * of a still picture behind an arrowhead. `DiagramConnector` draws it for a
 * diagram with a `connector`. A wider line in the ground color lies under it,
 * so it shows on the interface's light panels as well as on the scrim.
 */
export function SignalLine({
  source,
  card,
  connector: { to: port, at, by },
  frame,
  opacity,
  accent,
}: Readonly<Props>): ReactNode {
  const { easing } = useVideoProps({ name: "Connector", props: {} });
  const motion = useVideoMotion();
  const line = useSignalLine({ source, card, port });
  const pen = useSignalPen();
  const length = getSignalLength({
    frame,
    at,
    by,
    total: getLineLength(line),
    least: pen.head.length,
    easing: motion.curve(easing),
  });
  if (length === 0) {
    return null;
  }
  const { width, height } = CONTINUITY_STAGE;
  return (
    <svg
      className={css.signalLine}
      viewBox={`0 0 ${width} ${height}`}
      style={{ width, height, opacity }}
      fill="none"
    >
      <SignalStroke
        line={getLineUntil({ line, length })}
        pen={pen}
        accent={accent}
      />
    </svg>
  );
}
