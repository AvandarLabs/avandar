import { getDiagramMark } from "../OverlayMotion/getDiagramMark/getDiagramMark";
import { type Props } from "./DiagramConnectorShared/DiagramConnectorShared.types";
import { DiagramOutline } from "./DiagramOutline/DiagramOutline";
import { DiagramSpotlight } from "./DiagramSpotlight/DiagramSpotlight";
import { SignalConnector } from "./SignalConnector";
import type { ReactNode } from "react";

/**
 * The mark around a diagram's source and, for a signal, the connector line to
 * the diagram. The spotlight dims everything around the source with the
 * theme's scrim. The bracket treatment of a still diagram outlines it instead,
 * and the connector draws through the theme's shape sketch. A diagram with a
 * `connector` of its own gets a line that grows to its port.
 */
export function DiagramConnector({ content, frame, accent }: Props): ReactNode {
  const mark = getDiagramMark({ content, frame });
  if (!mark) {
    return null;
  }
  const { diagram, source, opacity } = mark;
  const isOutlined = content.effect === "bracket" && diagram.pose === "still";
  return (
    <>
      {isOutlined ? (
        <DiagramOutline source={source} opacity={opacity} accent={accent} />
      ) : (
        <DiagramSpotlight source={source} opacity={opacity} />
      )}
      <SignalConnector
        content={content}
        frame={frame}
        accent={accent}
        mark={mark}
      />
    </>
  );
}
