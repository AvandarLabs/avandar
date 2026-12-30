import { useVideoMotion } from "../../videoTheme/useVideoMotion";
import { useVideoProps } from "../../videoTheme/videoThemeHelpers";
import { OverlayMotion } from "../OverlayMotion/OverlayMotion";
import { ConnectorLine } from "./ConnectorLine/ConnectorLine";
import { SignalLine } from "./SignalLine/SignalLine";
import type { getDiagramMark } from "../OverlayMotion/getDiagramMark/getDiagramMark";
import type { Props as ConnectorProps } from "./DiagramConnectorShared/DiagramConnectorShared.types";
import type { ReactNode } from "react";

type Props = ConnectorProps & {
  mark: NonNullable<ReturnType<typeof getDiagramMark>>;
};

/**
 * The line of a signal, which `DiagramConnector` draws beside its mark. It
 * grows to a port when the diagram has a `connector`, and otherwise fades in.
 */
export function SignalConnector({
  content,
  frame,
  accent,
  mark: { diagram, source, opacity },
}: Readonly<Props>): ReactNode {
  const theme = useVideoProps({ name: "Connector", props: {} });
  const motion = useVideoMotion();
  const { overlay, connector } = diagram;
  if (connector) {
    return content.effect === "signal" ? (
      <SignalLine
        source={source}
        frame={frame}
        accent={accent}
        card={overlay.target}
        connector={connector}
        opacity={opacity}
      />
    ) : null;
  }
  const signal =
    frame < overlay.at
      ? 0
      : OverlayMotion.getConnectorProgress({
          frame,
          effect: content.effect,
          signalAt: content.signalAt,
          timing: {
            duration: motion.scale(theme.drawIn),
            easing: motion.curve(theme.easing),
          },
        });
  return signal > 0 ? (
    <ConnectorLine
      source={source}
      target={overlay.target}
      opacity={opacity * signal}
      accent={accent}
    />
  ) : null;
}
