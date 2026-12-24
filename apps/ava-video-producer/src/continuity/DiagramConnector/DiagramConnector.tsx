import { useVideoMotion } from "../../videoTheme/useVideoMotion";
import { useVideoProps } from "../../videoTheme/videoThemeHelpers";
import { getDiagramMark } from "../OverlayMotion/getDiagramMark";
import { OverlayMotion } from "../OverlayMotion/OverlayMotion";
import { ConnectorLine } from "./ConnectorLine/ConnectorLine";
import { type Props } from "./DiagramConnectorShared/DiagramConnectorShared.types";
import { DiagramOutline } from "./DiagramOutline/DiagramOutline";
import { DiagramSpotlight } from "./DiagramSpotlight/DiagramSpotlight";
import type { ReactNode } from "react";
/**
 * The mark around a diagram's source and, for a signal, the connector line to
 * the diagram. The spotlight dims everything around the source with the
 * theme's scrim. The bracket treatment of a still diagram outlines it instead,
 * and the connector draws through the theme's shape sketch.
 */
export function DiagramConnector({ content, frame, accent }: Props): ReactNode {
  const connector = useVideoProps({ name: "Connector", props: {} });
  const motion = useVideoMotion();
  const { easing } = motion.reveal;
  const mark = getDiagramMark({ content, frame, easing });
  if (!mark) {
    return null;
  }
  const { diagram, source, opacity } = mark;
  const signal =
    frame < diagram.overlay.at
      ? 0
      : OverlayMotion.getConnectorProgress({
          frame,
          effect: content.effect,
          signalAt: content.signalAt,
          timing: {
            duration: motion.scale(connector.drawIn),
            easing: motion.curve(connector.easing),
          },
        });
  const isOutlined = content.effect === "bracket" && diagram.pose === "still";
  return (
    <>
      {isOutlined ? (
        <DiagramOutline source={source} opacity={opacity} accent={accent} />
      ) : (
        <DiagramSpotlight source={source} opacity={opacity} />
      )}
      {signal > 0 && (
        <ConnectorLine
          source={source}
          target={diagram.overlay.target}
          opacity={opacity * signal}
          accent={accent}
        />
      )}
    </>
  );
}
