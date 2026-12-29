import { VIDEO_FONT_REGISTRY } from "../../../videoTheme/videoFontRegistry/VideoFonts";
import { Text } from "../../graphics-common/Text";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint/measureSlotForPaint";
import { getSingleLineSlotFromHint } from "../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import type { DotMatrixInput } from "../../presets/DotMatrix/DotMatrix.schema";
import type { TextFitHint } from "../../textFit/textFit.types";
import type { ReactNode } from "react";

type Props = {
  group: DotMatrixInput["groups"][number];
  index: number;
  /** Left edge of the entry's swatch, which is also the entry's identity. */
  x: number;
  isVisible: boolean;
  accent: string;
  inactive: string;
  dimmed: number;
};

type CheckHiddenLabelOptions = {
  group: Props["group"];
  index: number;
  x: number;
  role: ReturnType<
    typeof GraphicThemeHooks.useGraphicTokens
  >["text"]["graphic"]["caption"];
  collector: ReturnType<typeof useTextFitCollector>;
  hint: TextFitHint;
};

function _checkHiddenLabel({
  group,
  index,
  x,
  role,
  collector,
  hint,
}: Readonly<CheckHiddenLabelOptions>): void {
  if (VIDEO_FONT_REGISTRY[role.fontId].source !== "curated") {
    const slot = getSingleLineSlotFromHint({
      item: "dot-matrix",
      tokenPath: "text.graphic.caption",
      role,
      fontSize: role.fontSize,
      text: group.label,
      x: x + 16,
      y: 498,
      hint: { ...hint, slotId: `groups.${index}.label` },
    });
    measureSlotForPaint({
      collector,
      slot: { ...slot, purpose: "classic-validation" },
    });
  }
}
/** Draws a cohort legend entry and retains its label-only Classic admission. */
export function CohortLegendEntry({
  group,
  index,
  x,
  isVisible,
  accent,
  inactive,
  dimmed,
}: Readonly<Props>): ReactNode {
  const role = GraphicThemeHooks.useGraphicTokens().text.graphic.caption;
  const collector = useTextFitCollector();
  const hint = {
    slotId: `groups.${index}.legend`,
    fieldPath: ["groups", index, "label"],
    classicReference: { fontId: "arial", fontSize: 17, width: 124 } as const,
    classicValidation: { policy: "target", text: group.label } as const,
  };
  if (!isVisible) {
    _checkHiddenLabel({ group, index, x, role, collector, hint });
    return null;
  }
  return (
    <>
      <circle
        cx={x}
        cy={492}
        r={5}
        fill={group.selected ? accent : inactive}
        fillOpacity={group.selected ? undefined : dimmed}
      />
      <Text role="caption" x={x + 16} y={498} fit={hint}>
        {group.value} {group.label}
      </Text>
    </>
  );
}
