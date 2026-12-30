import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { SteadyRect } from "../../primitives/SteadyShape/SteadyRect";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "./QueryColumnCacheGrowth.schema";
import type { ReactNode } from "react";

type Props = {
  request: Input["requests"][number];
  index: number;
  /** The table holds every column this request asks for. */
  isAnswered: boolean;
  accent: string;
};

function _getRequestFits({
  index,
  radius,
  stroke,
}: Readonly<{ index: number; radius: number; stroke: number }>) {
  const container = {
    left: 60 + index * 440,
    top: 54,
    width: 400,
    height: 124,
    radius: radius,
    stroke: stroke,
  };
  return [
    {
      slotId: `requests.${index}.label`,
      fieldPath: ["requests", index, "label"],
      container,
    },
  ];
}

/** One request, with a check once the table can answer it. */
export function CacheRequestCard(props: Readonly<Props>): ReactNode {
  const { request, index, isAnswered, accent } = props;
  const style = GraphicThemeHooks.useGraphicProps({
    name: "QueryColumnCacheGrowth",
    props: {},
  });
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const { color, sketch } = GraphicThemeHooks.useGraphicTokens();
  return (
    <g>
      <SteadyRect
        x={60 + index * 440}
        y={54}
        width={400}
        height={124}
        rx={scales.corner(style.cardRadius)}
        fill={color.elevated}
        stroke={isAnswered ? accent : color.line}
        strokeWidth={scales.stroke(style.cardStrokeWidth)}
      />
      <LabelSlots
        fits={_getRequestFits({
          index,
          radius: scales.corner(style.cardRadius),
          stroke: scales.stroke(style.cardStrokeWidth) / 2,
        })}
        labels={[[request.label, 80 + index * 440, 82, 330, 18, 3]]}
      />
      {isAnswered ? (
        <SteadyShape
          shape={{
            kind: "path",
            d: `M${420 + index * 440} 132 l10 10 l18 -26`,
          }}
          profile={sketch.shape}
          data-covered="true"
          data-covered-request={index}
          stroke={accent}
          strokeWidth={scales.stroke(style.checkWidth)}
          fill="none"
        />
      ) : undefined}
    </g>
  );
}
