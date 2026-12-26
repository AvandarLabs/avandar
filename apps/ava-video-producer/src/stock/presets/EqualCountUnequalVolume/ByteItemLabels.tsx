import { LabelSlots } from "../../primitives/LabelSlots/LabelSlots";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { ByteItemShared } from "./ByteItem/ByteItemShared";
import { getByteLabelFromBytes } from "./getByteLabelFromBytes";
import type { Input } from "./EqualCountUnequalVolume.schema";
import type { ReactNode } from "react";

type Props = {
  item: Input["groups"][number]["items"][number];
  input: Input;
  itemIndex: number;
  groupIndex: number;
  x: number;
  y: number;
};

function useCountTabFit(x: number, y: number) {
  const tokens = GraphicThemeHooks.useGraphicTokens();
  const scales = GraphicThemeHooks.useGraphicShapeScales();
  const container = {
    left: x,
    top: y - 15,
    width: 365,
    height: 34,
    stroke: 0.5,
    radius: tokens.sketch.box.roughness
      ? 0
      : scales.corner(ByteItemShared.TAB_CORNER),
  };
  return {
    container,
    unsupportedGeometry: tokens.sketch.box.roughness
      ? ("rough-box" as const)
      : undefined,
  };
}

function _getItemFit({
  itemPath,
  field,
  boxFit,
}: Readonly<{
  itemPath: readonly ["groups", number, "items", number];
  field: "label" | "bytes";
  boxFit: ReturnType<typeof useCountTabFit>;
}>) {
  const fieldPath = [...itemPath, field];
  return { ...boxFit, fieldPath, slotId: fieldPath.join(".") };
}

/** Full authored item labels and optional rounded byte display. */
export function ByteItemLabels({
  item,
  itemIndex,
  groupIndex,
  input,
  x,
  y,
}: Readonly<Props>): ReactNode {
  const boxFit = useCountTabFit(x, y);
  const itemPath = ["groups", groupIndex, "items", itemIndex] as const;
  return (
    <g>
      <LabelSlots
        fits={[_getItemFit({ itemPath, field: "label", boxFit })]}
        labels={[[item.label, x + 10, y - 1, 220, 12, 2]]}
      />
      {input.showItemSizes ? (
        <LabelSlots
          fits={[_getItemFit({ itemPath, field: "bytes", boxFit })]}
          labels={[
            [
              getByteLabelFromBytes({
                bytes: item.bytes,
                displayUnit: input.measure.displayUnit,
              }),
              x + 225,
              y,
              130,
              12,
              2,
            ],
          ]}
        />
      ) : null}
    </g>
  );
}
