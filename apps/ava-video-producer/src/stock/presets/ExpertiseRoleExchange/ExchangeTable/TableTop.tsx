import { SteadyShape } from "../../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../../primitives/useCappedStroke/useCappedStroke";
import { useQuietLineColor } from "../../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { TABLE } from "../exchangeLayout.constants";
import type { Input } from "../ExpertiseRoleExchange.schema";
import type { ExchangeScene } from "../useExchangeScene";
import type { ReactNode } from "react";

type Props = Pick<ExchangeScene, "gripX" | "tool" | "toolExit" | "topicIndex"> &
  Pick<Input, "topics"> & {
    frame: number;
    accent: string;
  };

/** The table's top and its two legs. */
export function TableTop({
  accent,
}: Readonly<Pick<Props, "accent">>): ReactNode {
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  const strokeWidth = useCappedStroke("emphasis");
  const stroke = useQuietLineColor({ accent, on: "ground" });
  const { left, right, top, bottom, legs } = TABLE;
  const outline = [
    `M${left} ${top} H${right} V${bottom} H${left} Z`,
    `M${left + legs.inset} ${bottom} V${legs.bottom}`,
    `M${right - legs.inset} ${bottom} V${legs.bottom}`,
  ];
  return (
    <g data-table="">
      <SteadyShape
        shape={{ kind: "path", d: outline.join(" ") }}
        profile={sketch.shape}
        fill={color.surface}
        {...{ stroke, strokeWidth }}
      />
    </g>
  );
}
