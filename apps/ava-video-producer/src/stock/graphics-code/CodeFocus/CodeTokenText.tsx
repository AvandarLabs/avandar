import { prop } from "@avandar/utils";
import { getTextPresentationFromRun } from "../../../textMetrics/theme/getTextPresentationFromRun";
import { getEffectiveStockTextStyle } from "../../graphics-common/getEffectiveStockTextStyle";
import { measureSlotForPaint } from "../../textFit/measureSlotForPaint/measureSlotForPaint";
import { getSingleLineSlotFromHint } from "../../textFit/textFitSlotHelpers";
import { useTextFitCollector } from "../../textFit/useTextFitCollector";
import { GraphicThemeHooks } from "../../theme/GraphicThemeHooks/GraphicThemeHooks";
import { CodeSpans } from "./CodeSpans";
import type { CodeFocusInput } from "../../presets/CodeFocus/CodeFocus.schema";
import type { ReactElement, ReactNode, SVGProps } from "react";

type Props = {
  codeTokens: CodeFocusInput["lines"][number];
  index: number;
  accent: string;
  children: ReactElement<SVGProps<SVGTextElement>>;
};

function useCodeLineSlot({ codeTokens, index, children }: Readonly<Props>) {
  const theme = GraphicThemeHooks.useGraphicTheme();
  const shapes = GraphicThemeHooks.useGraphicShapeScales();
  const style = getEffectiveStockTextStyle({
    role: theme.semantic.text.graphic.code,
    codeRole: theme.semantic.text.graphic.code,
    fontSizes: theme.mantine.fontSizes,
  });
  const inset = shapes.stroke(theme.components.Panel.strokeWidth) / 2;
  const top = 164 + shapes.stroke(theme.components.CodeWindow.dividerWidth) / 2;
  const bottom =
    478 - shapes.stroke(theme.components.CodeFocus.dividerWidth) / 2;
  return getSingleLineSlotFromHint({
    item: "code-focus",
    tokenPath: "text.graphic.code",
    ...style,
    text: codeTokens.map(prop("text")).join(""),
    x: Number(children.props.x),
    y: Number(children.props.y),
    hint: {
      slotId: `lines.${index}`,
      fieldPath: ["lines", index],
      width: 718,
      bounds: {
        x: 70 + inset,
        y: top,
        width: 820 - 2 * inset,
        height: bottom - top,
      },
      classicReference: { fontId: "courier", fontSize: 21 },
    },
  });
}

/** Measures the joined code line to preserve color boundaries. */
export function CodeTokenText(props: Readonly<Props>): ReactNode {
  const { children, codeTokens, index, accent } = props;
  const slot = useCodeLineSlot(props);
  const collector = useTextFitCollector();
  const filter = GraphicThemeHooks.useGraphicFilter("text.graphic.code");
  const measured = measureSlotForPaint({ collector, slot });
  if (!measured || measured.profile === "classic") {
    return measured ? children : null;
  }
  const { role } = slot;
  const presentation = getTextPresentationFromRun({
    style: measured.style,
    run: measured.layout.lines[0]?.run,
  });
  return (
    <text
      style={presentation.attributes}
      aria-label={slot.text}
      data-text-slot={slot.slotId}
      textAnchor="start"
      filter={filter}
      fillOpacity={role.alpha < 1 ? role.alpha : undefined}
      strokeWidth={role.strokeWidth}
      paintOrder={role.strokeWidth ? "stroke" : undefined}
      xmlSpace="preserve"
    >
      <CodeSpans {...{ slot, codeTokens, index, accent, presentation }} />
    </text>
  );
}
