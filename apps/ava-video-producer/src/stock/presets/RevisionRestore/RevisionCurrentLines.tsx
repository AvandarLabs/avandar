import { FitText } from "../../primitives/FitText/FitText";
import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { TextFitContainer } from "../../textFit/textFit.types";
import type { Input } from "./RevisionRestore.schema";
import type { ReactNode } from "react";

/** The rendered line and the revision that owns its current text. */
export type RevisionContentLine = {
  text: string | undefined;
  revisionIndex: number;
};

type Props = {
  input: Input;
  content: readonly RevisionContentLine[];
  previous: string[];
  selected: string[];
  frame: number;
  container: TextFitContainer;
};
function _createLineFit({
  index,
  revisionIndex,
  container,
}: Readonly<{
  index: number;
  revisionIndex: number;
  container: TextFitContainer;
}>) {
  return {
    slotId: `current.content.${index}`,
    fieldPath: ["revisions", revisionIndex, "content", index],
    container,
  };
}

/** Positional line slots replace current text and clear change notches. */
export function RevisionCurrentLines(props: Readonly<Props>): ReactNode {
  const { input, content, previous, selected, frame, container } = props;
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  return (
    <g>
      {content.map(({ text, revisionIndex }, index) => {
        return (
          <g key={index}>
            {text !== undefined ? (
              <FitText
                fit={_createLineFit({ index, revisionIndex, container })}
                text={text}
                x={294}
                y={176 + index * 53}
                width={370}
                fontSize={16}
                maxLines={3}
                normalizeWhitespace
                breakLongWords
              />
            ) : undefined}
            {input.showChangedLines &&
            frame < 126 &&
            previous[index] !== selected[index] ? (
              <SketchedShape
                shape={{ kind: "path", d: `M278 ${168 + index * 53} h8` }}
                profile={tokens.sketch.shape}
                data-change-notch={index}
                stroke={tokens.color.highlight}
                strokeWidth={scales.stroke(tokens.stroke.heavy)}
              />
            ) : undefined}
          </g>
        );
      })}
    </g>
  );
}
