import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ConvoyCaptionSlots } from "./ConvoyCaptionSlots/ConvoyCaptionSlots";
import { ConvoyCheckedRawText } from "./ConvoyCheckedRawText";
import { ConvoyRouteLabels } from "./ConvoyRouteLabels/ConvoyRouteLabels";
import type { Input } from "./ConvoyRouteDetour.schema";
import type { ReactNode } from "react";

type Props = { input: Input; accent: string };
/** Fixed label rails stay outside the complete authored road region. */
export function ConvoyCopy({ input, accent }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const slots: ReadonlyArray<Readonly<{ slotId: string; color: string }>> = [
    { slotId: "scenarioCaption", color: tokens.color.text },
    { slotId: "locations.depotLabel", color: tokens.color.text },
    { slotId: "locations.destinationLabel", color: tokens.color.text },
    { slotId: "locations.junctionLabel", color: tokens.color.text },
    { slotId: "obstruction.label", color: tokens.color.highlight },
  ];
  return (
    <g>
      <ConvoyCaptionSlots slots={slots} />
      {[0, 1, 2].map((index) => {
        return (
          <ConvoyCheckedRawText
            key={index}
            slotId={`copy.index.${index}`}
            fill={tokens.color.accentAlt}
          >
            <text
              x={40 + index * 300}
              y={95}
              fill={tokens.color.accentAlt}
              fontFamily={tokens.text.graphic.value.fontFamily}
              fontWeight={tokens.text.graphic.value.fontWeight}
              fontSize={tokens.text.graphic.value.fontSize}
            >
              {index + 1}
            </text>
          </ConvoyCheckedRawText>
        );
      })}
      <ConvoyRouteLabels input={input} accent={accent} tokens={tokens} />
    </g>
  );
}
