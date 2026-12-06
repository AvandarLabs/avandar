import { FitText } from "../../../primitives/FitText/FitText";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ResponseStroke } from "./ResponseStroke";
import type { Input } from "../PocketInference.schema";
import type { ReactNode } from "react";

type Props = { input: Input; accent: string };
/**
 * Response lines are literal authored content whose quantity owns the writing
 * strokes.
 */
export function ResponseWriting({ input, accent }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  // The fold reveals the fixed text inside the response card's settled box.
  const container = {
    left: 202,
    top: 336,
    width: 556,
    height: 142,
    radius: scales.corner(3),
    stroke: 0.5,
  };
  const labels = _createResponseLabels(input, accent, tokens.color.text);
  return (
    <g>
      {input.showLabels
        ? labels.map(({ fieldPath, ...label }) => {
            return (
              <FitText
                key={label.y}
                {...label}
                fit={{ slotId: fieldPath.join("."), fieldPath, container }}
                x={214}
                width={532}
                fontSize={12}
                normalizeWhitespace
                breakLongWords
              />
            );
          })
        : input.response.lines.map((_, index) => {
            // prettier-ignore
            // This branch draws fixed decorative stroke slots,
            // not the response-line data. Only the slot index
            // determines its geometry.
            // react-doctor-disable-next-line no-array-index-as-key
            return <ResponseStroke key={index} index={index} accent={accent} />;
          })}
    </g>
  );
}

function _createResponseLabels(
  input: Input,
  accent: string,
  textColor: string,
) {
  return [
    {
      fieldPath: ["response", "label"],
      text: input.response.label,
      y: 354,
      maxLines: 1,
      color: accent,
    },
    ...input.response.lines.map((text, index) => {
      return {
        fieldPath: ["response", "lines", index],
        text,
        y: 378 + index * 34,
        maxLines: 2,
        color: textColor,
      };
    }),
  ];
}
