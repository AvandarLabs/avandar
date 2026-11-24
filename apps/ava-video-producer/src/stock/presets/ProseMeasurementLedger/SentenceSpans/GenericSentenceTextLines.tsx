import { getTextPresentationFromRun } from "../../../../textMetrics/theme/getTextPresentationFromRun";
import type {
  TextLayoutLine,
  TextStyle,
} from "../../../../textMetrics/textMetrics.types";
import type { ReactNode } from "react";

type Props = {
  lines: readonly TextLayoutLine[];
  style: Readonly<TextStyle>;
  x: number;
  y: number;
};

/** Renders positioned `<tspan>` glyphs for one generic measured sentence. */
export function GenericSentenceTextLines({
  lines,
  style,
  x,
  y,
}: Readonly<Props>): ReactNode {
  const firstBaseline = lines[0]?.baseline ?? 0;
  return (
    <>
      {lines.map((line) => {
        const presentation = getTextPresentationFromRun({
          style,
          run: line.run,
        });
        const lineY = y + line.baseline - firstBaseline;
        return presentation.profile === "generic"
          ? presentation.spans.map((span, spanIndex) => {
              return (
                <tspan
                  key={`${line.start}:${span.start}:${spanIndex}`}
                  x={x + span.x}
                  y={lineY + span.y}
                  fontFamily={span.fontFamily}
                  fontWeight={span.fontWeight}
                  letterSpacing={span.letterSpacing}
                >
                  {span.text}
                </tspan>
              );
            })
          : null;
      })}
    </>
  );
}
