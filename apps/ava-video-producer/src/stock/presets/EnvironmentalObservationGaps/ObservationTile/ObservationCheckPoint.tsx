import { Text } from "../../../graphics-common/Text";
import { SketchedShape } from "../../../primitives/SketchedShape";
import { useStockRawTextSlot } from "../../../primitives/useStockRawTextSlot";
import type { GraphicThemeHooks } from "../../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { makeObservationLayoutFromInput } from "../makeObservationLayoutFromInput";
import type { ReactNode } from "react";

type Props = {
  check: ReturnType<typeof makeObservationLayoutFromInput>["checks"][number];
  tokens: ReturnType<typeof GraphicThemeHooks.useGraphicTokens>;
  scales: ReturnType<typeof GraphicThemeHooks.useGraphicShapeScales>;
};

/** Renders one mounted point-check circle and its checked badge number. */
export function ObservationCheckPoint({
  check,
  tokens,
  scales,
}: Readonly<Props>): ReactNode {
  const badgeSlot = useStockRawTextSlot(`fieldChecks.${check.key - 1}.badge`);
  return (
    <g>
      <SketchedShape
        shape={{ kind: "circle", cx: check.x, cy: check.y, r: 5 }}
        profile={tokens.sketch.shape}
        data-point-check={check.id}
        fill={tokens.color.highlight}
        stroke={tokens.color.ground}
        strokeWidth={scales.stroke(tokens.stroke.hairline)}
      />
      <Text
        x={badgeSlot.x}
        y={badgeSlot.y}
        role="data"
        fill={tokens.color.highlight}
        slotContext={badgeSlot}
      >
        {badgeSlot.text}
      </Text>
    </g>
  );
}
