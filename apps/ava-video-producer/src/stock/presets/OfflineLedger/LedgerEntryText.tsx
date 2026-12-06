import { FitText } from "../../primitives/FitText/FitText";
import { SketchedShape } from "../../primitives/SketchedShape";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { Input } from "./OfflineLedger.schema";
import type { ReactNode } from "react";

type Props = {
  entry: Input["entries"][number];
  index: number;
  y: number;
  showLabels: boolean;
};
/** Complete entry text occupies fixed two-line label and value slots. */
export function LedgerEntryText(props: Readonly<Props>): ReactNode {
  const { entry, index, y, showLabels } = props;
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const container = {
    left: 194,
    top: 162,
    width: 572,
    height: 252,
    radius: scales.corner(3),
    stroke: 0.5,
  };
  const labels = [
    { field: "label", text: entry.label, x: 232, width: 220 },
    { field: "value", text: entry.value, x: 472, width: 280 },
  ];
  return showLabels ? (
    <g>
      {labels.map(({ field, text, x, width }) => {
        return (
          <FitText
            key={x}
            {...{ text, x, width, y }}
            fit={{
              slotId: `entries.${index}.${field}`,
              fieldPath: ["entries", index, field],
              container,
            }}
            fontSize={14}
            maxLines={2}
            normalizeWhitespace
            breakLongWords
          />
        );
      })}
    </g>
  ) : (
    <SketchedShape
      shape={{ kind: "path", d: `M232 ${y - 7} H420 M472 ${y - 7} H718` }}
      profile={tokens.sketch.shape}
      stroke={tokens.color.inactive}
      strokeWidth={scales.stroke(tokens.stroke.emphasis)}
    />
  );
}
