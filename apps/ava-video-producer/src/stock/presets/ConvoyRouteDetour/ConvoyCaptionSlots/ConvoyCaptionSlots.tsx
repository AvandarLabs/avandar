import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ConvoyLabel } from "../ConvoyLabel";
import { CONVOY_ROOMS, type useConvoyTypes } from "../useConvoyTypes";
import type { Input } from "../ConvoyRouteDetour.schema";
import type { ComponentProps, ReactNode } from "react";

type CaptionLabel = ComponentProps<typeof ConvoyLabel>;

type Props = { input: Input; types: ReturnType<typeof useConvoyTypes> };

function _getCaptionLabels({
  input,
  types,
  color,
}: Readonly<
  Props & {
    color: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>["color"];
  }
>): CaptionLabel[] {
  const { caption, rail, key } = CONVOY_ROOMS;
  const railLabels = (
    ["depotLabel", "junctionLabel", "destinationLabel"] as const
  ).map((field, index): CaptionLabel => {
    return {
      ...rail,
      text: input.locations[field],
      type: types.rail,
      x: 65 + index * 300,
      color: color.text,
      fieldPath: ["locations", field],
    };
  });
  return [
    {
      ...caption,
      text: input.scenarioCaption,
      type: types.caption,
      x: 40,
      color: color.text,
      fieldPath: ["scenarioCaption"],
    },
    ...railLabels,
    {
      ...key,
      text: input.obstruction.label,
      type: types.key,
      x: 40,
      width: 280,
      bottom: undefined,
      color: color.highlight,
      fieldPath: ["obstruction", "label"],
    },
  ];
}

/** Paints the heading, location and obstruction rails for ConvoyCopy. */
export function ConvoyCaptionSlots({
  input,
  types,
}: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const labels = _getCaptionLabels({ input, types, color: tokens.color });
  return (
    <>
      {labels.map((label) => {
        return <ConvoyLabel key={label.fieldPath.join(".")} {...label} />;
      })}
    </>
  );
}
