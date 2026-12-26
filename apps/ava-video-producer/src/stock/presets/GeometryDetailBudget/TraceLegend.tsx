import { RoomyLabel } from "../../primitives/RoomyLabel/RoomyLabel";
import { useRoomyType } from "../../primitives/RoomyLabel/useRoomyType";
import { SteadyShape } from "../../primitives/SteadyShape/SteadyShape";
import { useCappedStroke } from "../../primitives/useCappedStroke/useCappedStroke";
import { useQuietLineColor } from "../../primitives/useQuietLineColor/useQuietLineColor";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "./GeometryDetailBudget.schema";
import type { ReactNode } from "react";

type Props = { labels: Input["labels"]; accent: string };

/** The length of a sample. */
const SAMPLE_WIDTH = 46;
const FIELDS = [
  { field: "original", x: 40, width: 340 },
  { field: "simplified", x: 480, width: 380 },
] as const;

/** A sample of the line as it was and one of the line that is left. */
function _getSamplePath({
  field,
  x,
}: Readonly<{ field: (typeof FIELDS)[number]["field"]; x: number }>): string {
  return field === "simplified"
    ? `M${x} 142 L${x + 23} 132 L${x + SAMPLE_WIDTH} 142`
    : `M${x} 142 L${x + 8} 134 L${x + 15} 145 L${x + 23} 132 L${x + 32} 143 L${x + 39} 136 L${x + SAMPLE_WIDTH} 142`;
}

/** Paired line samples name the two lines that lie over each other. */
export function TraceLegend({ labels, accent }: Readonly<Props>): ReactNode {
  const { sketch } = GraphicThemeHooks.useGraphicTokens();
  const quiet = useQuietLineColor({ accent, on: "ground" });
  const [usual, emphasis] = [
    useCappedStroke("default"),
    useCappedStroke("emphasis"),
  ];
  const rooms = FIELDS.map(({ field, width }) => {
    return { text: labels[field], width, maxLines: 2, y: 142, bottom: 164 };
  });
  const type = useRoomyType({ step: "3xs", rooms });
  return FIELDS.map(({ field, x }, index) => {
    const isOriginal = field === "original";
    return (
      <g key={field} data-trace-legend={field}>
        <SteadyShape
          data-trace-sample={field}
          data-sample-right={x + SAMPLE_WIDTH}
          data-sample-top={130}
          shape={{ kind: "path", d: _getSamplePath({ field, x }) }}
          profile={sketch.shape}
          stroke={isOriginal ? quiet : accent}
          strokeWidth={isOriginal ? usual : emphasis}
        />
        <RoomyLabel
          {...rooms[index]}
          x={x + 60}
          type={type}
          fit={{ slotId: `labels.${field}`, fieldPath: ["labels", field] }}
        />
      </g>
    );
  });
}
