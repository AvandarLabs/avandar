import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { usePocketDeviceContainer } from "../pocketEnclosureHelpers";
import { PocketFitText } from "../PocketFitText";
import { ResponseStroke } from "./ResponseStroke";
import type { Input } from "../PocketInference.schema";
import type { ReactNode } from "react";

type Props = { input: Input; accent: string };
function useResponseEnclosures(deviceShape: Input["deviceShape"]) {
  const { stroke } = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  // The words are measured against the box the border opens to.
  const device = usePocketDeviceContainer(deviceShape);
  const container = {
    left: 202,
    top: 336,
    width: 556,
    height: 142,
    radius: scales.corner(3),
    stroke: 0.5,
  };
  const containers = [container, device];
  // As with the casing, the border counts at the theme's own width.
  const border = scales.stroke(stroke.default) / 2;
  // The accent path paints only the top and right edges of the card.
  const bounds = {
    x: 202,
    y: 336 + border,
    width: 556 - border,
    height: 142 - border,
  };
  return { containers, bounds };
}

function _createResponseLabels({
  input,
  accent,
  textColor,
}: Readonly<{ input: Input; accent: string; textColor: string }>) {
  return [
    {
      fieldPath: ["response", "label"],
      text: input.response.label,
      y: 354,
      maxLines: 1,
      bottom: 364,
      color: accent,
    },
    ...input.response.lines.map((text, index) => {
      return {
        fieldPath: ["response", "lines", index],
        text,
        y: 378 + index * 34,
        maxLines: 2,
        bottom: 396 + index * 34,
        color: textColor,
      };
    }),
  ];
}

/**
 * Response lines are literal authored content whose quantity owns the writing
 * strokes.
 */
export function ResponseWriting({ input, accent }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const { containers, bounds } = useResponseEnclosures(input.deviceShape);
  const labels = _createResponseLabels({
    input,
    accent,
    textColor: tokens.color.text,
  });
  return (
    <g>
      {input.showLabels
        ? labels.map(({ fieldPath, ...label }) => {
            return (
              <PocketFitText
                key={label.y}
                {...label}
                {...{ fieldPath, containers, bounds }}
                x={214}
                width={532}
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
