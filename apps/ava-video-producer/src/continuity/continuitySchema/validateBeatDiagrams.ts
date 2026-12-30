import type { ContinuityBeat } from "./continuitySchema";

type Diagrams = Extract<
  ContinuityBeat["content"],
  { kind: "composite" }
>["diagrams"];

/** Whether a mark with its own frame would start under an earlier mark. */
function _hasCrossingMarks(diagrams: Diagrams): boolean {
  return diagrams.some(({ focusAt }, position) => {
    return (
      focusAt !== undefined &&
      diagrams.slice(0, position).some(({ source, overlay }) => {
        return source !== null && overlay.until > focusAt;
      })
    );
  });
}

/** Check composite cue ordering and reading holds. */
export function validateBeatDiagrams({
  beat,
  issue,
}: Readonly<{ beat: ContinuityBeat; issue: (message: string) => void }>): void {
  if (beat.content.kind === "composite") {
    const { diagrams, signalAt } = beat.content;
    if (
      diagrams.some((diagram) => {
        return diagram.overlay.until >= beat.duration;
      })
    ) {
      issue("Floating explanations must finish within their beat");
    }
    if (
      diagrams[0].at !== 0 ||
      diagrams.some((diagram, position) => {
        return (
          diagram.at >= beat.duration ||
          (position > 0 && diagram.at <= diagrams[position - 1].at)
        );
      })
    ) {
      issue("Diagram cues must start at zero and increase within the beat");
    }
    if (_hasCrossingMarks(diagrams)) {
      issue("A mark must start after the previous diagram's mark has gone");
    }
    if (
      diagrams.some(({ connector }) => {
        return connector !== undefined && connector.at < signalAt;
      })
    ) {
      issue("A diagram's signal cannot leave before the beat's signal cue");
    }
    if (signalAt + 45 >= beat.duration) {
      issue("Causal signal needs a result hold");
    }
  }
}
