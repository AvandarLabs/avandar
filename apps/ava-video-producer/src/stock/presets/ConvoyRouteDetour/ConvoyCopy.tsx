import { MeasuredSvgText } from "../../graphics-common/MeasuredSvgText";
import { STOCK_TEXT_CANVAS } from "../../primitives/stockTextSlots";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ConvoyCaptionSlots } from "./ConvoyCaptionSlots/ConvoyCaptionSlots";
import { ConvoyRouteLabels } from "./ConvoyRouteLabels/ConvoyRouteLabels";
import type { Input } from "./ConvoyRouteDetour.schema";
import type { ReactNode } from "react";

type Props = { input: Input; accent: string };
/** Fixed label rails stay outside the complete authored road region. */
export function ConvoyCopy({ input, accent }: Readonly<Props>): ReactNode {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  return (
    <g>
      <ConvoyCaptionSlots input={input} />
      {[0, 1, 2].map((index) => {
        return (
          <MeasuredSvgText
            key={index}
            role="value"
            fit={{
              slotId: `locationOrdinals.${index}`,
              fieldPath: ["locations"],
              bounds: STOCK_TEXT_CANVAS,
            }}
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
          </MeasuredSvgText>
        );
      })}
      <ConvoyRouteLabels {...{ input, accent, tokens }} />
    </g>
  );
}
