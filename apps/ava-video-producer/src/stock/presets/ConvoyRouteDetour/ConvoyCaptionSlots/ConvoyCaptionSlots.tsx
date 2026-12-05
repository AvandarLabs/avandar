import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ConvoyLabel } from "../ConvoyLabel";
import type { FitTextSize } from "../../../primitives/FitText/wrapTextToLines";
import type { Input } from "../ConvoyRouteDetour.schema";
import type { ReactNode } from "react";

type CaptionLabel = [
  string,
  number,
  number,
  number,
  FitTextSize,
  string,
  readonly string[],
];

/** Renders the text label with authored geometry. */
export function ConvoyCaptionSlots({
  input,
}: Readonly<{ input: Input }>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const labels = _getCaptionLabels(input, tokens.color);
  return (
    <>
      {labels.map(([text, x, y, width, fontSize, color, fieldPath]) => {
        return (
          <ConvoyLabel
            key={`${x}:${y}`}
            {...{ text, x, y, width, fontSize, fieldPath }}
            maxLines={3}
            color={color}
          />
        );
      })}
    </>
  );
}

function _getCaptionLabels(
  input: Readonly<Input>,
  color: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>["color"],
): CaptionLabel[] {
  const railLabels = (
    ["depotLabel", "destinationLabel", "junctionLabel"] as const
  ).map((field, index): CaptionLabel => {
    return [
      input.locations[field],
      65 + index * 300,
      95,
      245,
      14,
      color.text,
      ["locations", field],
    ];
  });
  return [
    [input.scenarioCaption, 40, 38, 880, 16, color.text, ["scenarioCaption"]],
    ...railLabels,
    [
      input.obstruction.label,
      40,
      505,
      280,
      14,
      color.highlight,
      ["obstruction", "label"],
    ],
  ];
}
