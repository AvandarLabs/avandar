import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ConvoyLabel } from "../ConvoyLabel";
import type { Input } from "../ConvoyRouteDetour.schema";
import type { ComponentProps, ReactNode } from "react";

type CaptionLabel = Omit<ComponentProps<typeof ConvoyLabel>, "maxLines">;

function _getCaptionLabels({
  input,
  color,
}: Readonly<{
  input: Readonly<Input>;
  color: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>["color"];
}>): CaptionLabel[] {
  const railLabels = (
    ["depotLabel", "junctionLabel", "destinationLabel"] as const
  ).map((field, index): CaptionLabel => {
    return {
      text: input.locations[field],
      x: 65 + index * 300,
      y: 95,
      width: 245,
      bottom: 146,
      fontSize: 14,
      color: color.text,
      fieldPath: ["locations", field],
    };
  });
  return [
    {
      text: input.scenarioCaption,
      x: 40,
      y: 38,
      width: 880,
      bottom: 78,
      fontSize: 16,
      color: color.text,
      fieldPath: ["scenarioCaption"],
    },
    ...railLabels,
    {
      text: input.obstruction.label,
      x: 40,
      y: 505,
      width: 280,
      fontSize: 14,
      color: color.highlight,
      fieldPath: ["obstruction", "label"],
    },
  ];
}

/** Paints the heading, location and obstruction rails for ConvoyCopy. */
export function ConvoyCaptionSlots({
  input,
}: Readonly<{ input: Input }>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const labels = _getCaptionLabels({ input, color: tokens.color });
  return (
    <>
      {labels.map((label) => {
        return (
          <ConvoyLabel
            key={label.fieldPath.join(".")}
            {...label}
            maxLines={3}
          />
        );
      })}
    </>
  );
}
