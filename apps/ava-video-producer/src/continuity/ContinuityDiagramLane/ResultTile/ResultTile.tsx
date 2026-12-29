import { useVideoShapeScales } from "../../../videoTheme/useVideoShapeScales";
import {
  useVideoProps,
  useVideoTokens,
} from "../../../videoTheme/videoThemeHelpers";
import { getSolidColor } from "../../DiagramConnector/DiagramConnectorShared/getSolidColor";
import { StillDiagramCard } from "../StillDiagram/StillDiagramCard/StillDiagramCard";
import { getResultTextFromRequest } from "./getResultTextFromRequest/getResultTextFromRequest";
import { ResultTileWords } from "./ResultTileWords";
import type { StillDiagramSource } from "../StillDiagram/StillDiagram.types";
import type { ReactNode } from "react";

type Props = {
  diagram: StillDiagramSource;
  frame: number;
  accent: string;
};

/** The heaviest edge that still leaves the words of a tile free. */
const HEAVIEST = 6;

/**
 * What a still picture's calculation comes to, on a tile of its own beside the
 * picture. `ContinuityDiagramLane` draws it for a diagram with a `result`. The
 * tile comes and goes with the picture. It stands empty until the result's own
 * frame, and then shows the authored words and the calculated amount at once,
 * in the accent color.
 */
export function ResultTile({
  diagram: { overlay, result, request },
  frame,
  accent,
}: Readonly<Props>): ReactNode {
  const { color, stroke } = useVideoTokens();
  const scales = useVideoShapeScales();
  const { borderWidth } = useVideoProps({ name: "FloatingLabel", props: {} });
  if (!result || frame < overlay.at || frame >= overlay.until) {
    return null;
  }
  const isFilled = frame >= result.at;
  const filledEdge = {
    color: getSolidColor(accent),
    width: Math.min(scales.stroke(stroke.emphasis), HEAVIEST),
  };
  return (
    <StillDiagramCard
      overlay={{ ...overlay, target: result.tile }}
      frame={frame}
      edge={isFilled ? filledEdge : { color: color.line, width: borderWidth }}
    >
      <ResultTileWords
        text={`${result.words} ${getResultTextFromRequest(request)}`}
        tile={result.tile}
        isFilled={isFilled}
      />
    </StillDiagramCard>
  );
}
