import { useId } from "react";
import { StageTheme } from "../../../scenes/StageTheme/StageTheme";
import { useVideoTokens } from "../../../videoTheme/videoThemeHelpers";
import { FloatingDiagramGraphic } from "../FloatingDiagram/FloatingDiagramGraphic";
import css from "./StillDiagram.module.css";
import { StillDiagramCard } from "./StillDiagramCard";
import { useStillDiagramLayout } from "./useStillDiagramLayout";
import type { StillDiagramSource } from "./StillDiagram.types";
import type { ReactNode } from "react";

type Props = {
  diagram: StillDiagramSource;
  frame: number;
};

/**
 * A picture beside the interface, on one card with its label above it.
 * `ContinuityDiagramLane` draws it for a diagram with `pose: "still"`. It fades
 * in and out in its place, and nothing of it leaves the diagram's target but
 * its shadow and half of its outline.
 */
export function StillDiagram({ diagram, frame }: Readonly<Props>): ReactNode {
  const clipId = `still-${useId().replace(/[^a-zA-Z0-9_-]/g, "")}`;
  const { floatingLabel: role } = useVideoTokens().text.stage;
  const { label, picture } = useStillDiagramLayout(diagram);
  const { at, until } = diagram.overlay;
  if (frame < at || frame >= until) {
    return null;
  }
  const { x: left, y: top, width, height } = picture;
  return (
    <StillDiagramCard overlay={diagram.overlay} frame={frame}>
      <div
        className={css.stillDiagramLabel}
        style={{
          ...StageTheme.getStageTextStyle({ role, sizePx: label.fontSize }),
          left,
          top: label.y,
          width,
          // Classic's style keeps the role's own size.
          fontSize: label.fontSize,
          lineHeight: label.lineHeight,
        }}
      >
        {label.lines.join("\n")}
      </div>
      <div
        className={css.stillDiagramPicture}
        style={{ left, top, width, height }}
      >
        <FloatingDiagramGraphic
          diagram={diagram}
          frame={frame}
          clipId={clipId}
        />
      </div>
    </StillDiagramCard>
  );
}
