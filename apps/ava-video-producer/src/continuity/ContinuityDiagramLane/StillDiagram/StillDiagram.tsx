import { useId } from "react";
import { FloatingDiagramGraphic } from "../FloatingDiagram/FloatingDiagramGraphic";
import css from "./StillDiagram.module.css";
import { StillDiagramCard } from "./StillDiagramCard/StillDiagramCard";
import { StillDiagramLabel } from "./StillDiagramLabel/StillDiagramLabel";
import { StillDiagramPort } from "./StillDiagramPort/StillDiagramPort";
import { useStillDiagramLayout } from "./useStillDiagramLayout";
import type { StillDiagramSource } from "./StillDiagram.types";
import type { ReactNode } from "react";

type Props = {
  diagram: StillDiagramSource;
  frame: number;
  accent: string;
  /** Whether a signal comes to it, for which its connector needs a port. */
  hasPort: boolean;
};

/**
 * A picture beside the interface, on one card with its label above it.
 * `ContinuityDiagramLane` draws it for a diagram with `pose: "still"`. It fades
 * in and out in its place, and nothing of it leaves the diagram's target but
 * its shadow, half of its outline, and the port of its connector.
 */
export function StillDiagram({
  diagram,
  frame,
  accent,
  hasPort,
}: Readonly<Props>): ReactNode {
  const clipId = `still-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const { label, picture } = useStillDiagramLayout(diagram);
  const { at, until } = diagram.overlay;
  if (frame < at || frame >= until) {
    return null;
  }
  const { x: left, y: top, width, height } = picture;
  const { connector, payloadAt = at } = diagram;
  return (
    <StillDiagramCard overlay={diagram.overlay} frame={frame}>
      <StillDiagramLabel label={label} />
      <div
        className={css.stillDiagramPicture}
        style={{ left, top, width, height }}
      >
        {frame >= payloadAt ? (
          <FloatingDiagramGraphic
            diagram={diagram}
            frame={frame}
            clipId={clipId}
          />
        ) : null}
      </div>
      {hasPort && connector ? (
        <StillDiagramPort
          port={connector.to}
          card={diagram.overlay.target}
          accent={accent}
        />
      ) : null}
    </StillDiagramCard>
  );
}
