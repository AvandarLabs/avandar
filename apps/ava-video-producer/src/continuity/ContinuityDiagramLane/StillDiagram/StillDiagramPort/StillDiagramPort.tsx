import { SteadyShape } from "../../../../stock/primitives/SteadyShape/SteadyShape";
import { useVideoShapeScales } from "../../../../videoTheme/useVideoShapeScales";
import { useVideoTokens } from "../../../../videoTheme/videoThemeHelpers";
import { getSolidColor } from "../../../DiagramConnector/DiagramConnectorShared/getSolidColor";
import css from "./StillDiagramPort.module.css";
import type { ContinuityAnchor } from "../../../continuitySchema/continuitySchema";
import type { ReactNode } from "react";

type Props = {
  /** The port and its card, in stage pixels. */
  port: ContinuityAnchor;
  card: ContinuityAnchor;
  accent: string;
};

/**
 * The open socket on the edge of a `StillDiagram` card at which the line of its
 * connector arrives. It stands there from the card's first frame on, so the
 * line has a place to go to.
 */
export function StillDiagramPort({
  port,
  card,
  accent,
}: Readonly<Props>): ReactNode {
  const { color, sketch, stroke } = useVideoTokens();
  const scales = useVideoShapeScales();
  const { width, height } = port;
  const size = Math.min(width, height);
  // The ring stays inside its rectangle, whatever weight a theme gives it.
  const strokeWidth = Math.min(scales.stroke(stroke.default), size / 6);
  return (
    <svg
      className={css.stillDiagramPort}
      data-signal-port="true"
      style={{ left: port.x - card.x, top: port.y - card.y, width, height }}
    >
      <SteadyShape
        shape={{
          kind: "circle",
          cx: width / 2,
          cy: height / 2,
          r: (size - strokeWidth) / 2,
        }}
        profile={sketch.shape}
        fill={getSolidColor(color.ground)}
        stroke={getSolidColor(accent)}
        strokeWidth={strokeWidth}
      />
    </svg>
  );
}
