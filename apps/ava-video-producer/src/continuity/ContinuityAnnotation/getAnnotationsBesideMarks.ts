import type {
  ContinuityAnchor,
  ContinuityBeat,
  ProductAnnotation,
} from "../continuitySchema/continuitySchema";

type Content = Extract<ContinuityBeat["content"], { kind: "composite" }>;

function _isSameRect({
  rect,
  other,
}: Readonly<{ rect: ContinuityAnchor; other: ContinuityAnchor }>): boolean {
  return (["x", "y", "width", "height"] as const).every((side) => {
    return rect[side] === other[side];
  });
}

/**
 * The notation `ContinuityComposite` draws beside its diagrams' own marks. The
 * bracket treatment already outlines the source of a still diagram, so an
 * authored bracket around the same rectangle at the same time is left out.
 */
export function getAnnotationsBesideMarks({
  annotations,
  diagrams,
  effect,
  source,
}: Readonly<Content>): ProductAnnotation[] | undefined {
  if (effect !== "bracket") {
    return annotations;
  }
  return annotations?.filter((cue) => {
    return !(
      cue.kind === "bracket" &&
      diagrams.some(({ pose, overlay, focusAt, source: own = source }) => {
        return (
          pose === "still" &&
          own !== null &&
          _isSameRect({ rect: own, other: cue.target }) &&
          cue.at < overlay.until &&
          cue.until > (focusAt ?? overlay.at)
        );
      })
    );
  });
}
